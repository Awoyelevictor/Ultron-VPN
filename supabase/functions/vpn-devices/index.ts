import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { ...corsHeaders, "Cache-Control": "no-store" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    return json({ error: "method_not_allowed" }, 405);
  }

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) return json({ error: "service_not_configured" }, 503);

  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return json({ error: "unauthorized" }, 401);
  const userId = authData.user.id;

  if (req.method === "GET") {
    const { data, error } = await supabase
      .from("vpn_devices")
      .select("id,device_name,platform,app_version,created_at,last_seen_at,revoked_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) return json({ error: "device_list_failed" }, 500);
    return json({ devices: data });
  }

  if (req.method === "POST") {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }

    const deviceName = typeof body.device_name === "string" ? body.device_name.trim() : "";
    const platform = body.platform;
    const publicKey = body.wireguard_public_key;
    const appVersion = typeof body.app_version === "string" ? body.app_version.trim() : null;
    const platforms = ["android", "ios", "windows", "macos", "linux"];

    if (deviceName.length < 1 || deviceName.length > 80) return json({ error: "invalid_device_name" }, 400);
    if (typeof platform !== "string" || !platforms.includes(platform)) return json({ error: "invalid_platform" }, 400);
    if (typeof publicKey !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(publicKey)) {
      return json({ error: "invalid_wireguard_public_key" }, 400);
    }

    const { data, error } = await supabase.from("vpn_devices").insert({
      user_id: userId,
      device_name: deviceName,
      platform,
      wireguard_public_key: publicKey,
      app_version: appVersion,
    }).select("id,device_name,platform,created_at").single();

    if (error) {
      const duplicate = error.code === "23505";
      return json({ error: duplicate ? "device_key_already_registered" : "device_registration_failed" }, duplicate ? 409 : 400);
    }
    return json({ device: data }, 201);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const deviceId = typeof body.device_id === "string" ? body.device_id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deviceId)) {
    return json({ error: "invalid_device_id" }, 400);
  }

  // Revocation must remove every gateway peer, not merely hide the device
  // from the user's device list. This privileged client is used only after
  // the caller's JWT has been verified above.
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) return json({ error: "revocation_service_not_configured" }, 503);
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: device, error: deviceError } = await admin
    .from("vpn_devices")
    .select("id,user_id,wireguard_public_key,revoked_at")
    .eq("id", deviceId)
    .eq("user_id", userId)
    .maybeSingle();

  if (deviceError) return json({ error: "device_lookup_failed" }, 500);
  if (!device || device.revoked_at) return json({ error: "device_not_found_or_already_revoked" }, 404);

  const { data: peerJobs, error: jobsError } = await admin
    .from("vpn_gateway_jobs")
    .select("id,server_id,payload,status")
    .eq("device_id", deviceId)
    .eq("job_type", "peer_add")
    .in("status", ["queued", "running", "completed"]);

  if (jobsError) return json({ error: "peer_cleanup_lookup_failed" }, 503);

  const queuedIds = (peerJobs || []).filter((job) => job.status === "queued").map((job) => job.id);
  if (queuedIds.length > 0) {
    const { error } = await admin
      .from("vpn_gateway_jobs")
      .update({ status: "cancelled", completed_at: new Date().toISOString() })
      .in("id", queuedIds)
      .eq("status", "queued");
    if (error) return json({ error: "pending_peer_job_cancellation_failed" }, 503);
  }

  const peersToRemove = new Map<string, { server_id: string; public_key: string }>();
  for (const job of peerJobs || []) {
    if (job.status === "queued") continue;
    const publicKey = job.payload?.wireguard_public_key;
    if (typeof publicKey !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(publicKey)) continue;
    peersToRemove.set(job.server_id, { server_id: job.server_id, public_key: publicKey });
  }

  let cleanupJobsQueued = 0;
  for (const peer of peersToRemove.values()) {
    const { data: existing, error: existingError } = await admin
      .from("vpn_gateway_jobs")
      .select("id")
      .eq("device_id", deviceId)
      .eq("server_id", peer.server_id)
      .eq("job_type", "peer_remove")
      .in("status", ["queued", "running", "completed"])
      .limit(1);
    if (existingError) return json({ error: "peer_cleanup_check_failed" }, 503);
    if (existing && existing.length > 0) continue;

    const { error: insertError } = await admin.from("vpn_gateway_jobs").insert({
      server_id: peer.server_id,
      device_id: deviceId,
      job_type: "peer_remove",
      payload: { wireguard_public_key: peer.public_key },
    });
    if (insertError) return json({ error: "peer_cleanup_queue_failed" }, 503);
    cleanupJobsQueued += 1;
  }

  const { data: revoked, error: revokeError } = await admin
    .from("vpn_devices")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", deviceId)
    .eq("user_id", userId)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();

  if (revokeError) return json({ error: "device_revocation_failed" }, 500);
  if (!revoked) return json({ error: "device_not_found_or_already_revoked" }, 404);

  return json({
    revoked: true,
    device_id: revoked.id,
    peer_cleanup_jobs_queued: cleanupJobsQueued,
    peer_cleanup_pending: cleanupJobsQueued > 0,
    notice: cleanupJobsQueued > 0
      ? "Device credentials are revoked. Gateway peer removal is queued and completes when each gateway agent checks in."
      : "Device credentials are revoked. No completed gateway peer was found.",
  });
});
