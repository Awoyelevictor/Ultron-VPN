import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";

const app = express();
const port = Number(process.env.PORT || 8080);
const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const adminIds = new Set((process.env.ULTRON_ADMIN_USER_IDS || "").split(",").map(x => x.trim()).filter(Boolean));

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: false }));
app.use(express.json({ limit: "32kb" }));

const sha256 = value => createHash("sha256").update(value).digest("hex");
const fail = (res, status, error) => res.status(status).json({ error });

async function supabaseRest(path, { method = "GET", body, userToken } = {}) {
  if (!supabaseUrl || !serviceRoleKey) throw new Error("backend_not_configured");
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
    Prefer: "return=representation"
  };
  if (userToken) headers["X-User-Authorization"] = `Bearer ${userToken}`;
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    const error = new Error("database_request_failed");
    error.status = response.status;
    throw error;
  }
  return data;
}

async function requireUser(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token || token === req.headers.authorization) return fail(res, 401, "unauthorized");
    if (!supabaseUrl || !anonKey) return fail(res, 503, "auth_not_configured");
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return fail(res, 401, "unauthorized");
    req.user = await response.json();
    req.userToken = token;
    next();
  } catch {
    return fail(res, 503, "authentication_unavailable");
  }
}

function requireAdmin(req, res, next) {
  if (!adminIds.has(req.user.id)) return fail(res, 403, "admin_required");
  next();
}

async function requireAgent(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token || token === req.headers.authorization) return fail(res, 401, "agent_unauthorized");
    const hash = sha256(token);
    const agents = await supabaseRest(`vpn_gateway_agents?token_hash=eq.${hash}&select=id,server_id,status`);
    if (!agents?.length || agents[0].status === "disabled") return fail(res, 401, "agent_unauthorized");
    req.agent = agents[0];
    next();
  } catch {
    return fail(res, 503, "agent_auth_unavailable");
  }
}

app.get("/health", async (_req, res) => {
  let gatewayConfigured = false;
  try {
    const cutoff = encodeURIComponent(new Date(Date.now() - 90_000).toISOString());
    const online = await supabaseRest(`vpn_servers?status=eq.online&last_health_check_at=gte.${cutoff}&select=id&limit=1`);
    gatewayConfigured = Array.isArray(online) && online.length > 0;
  } catch {
    // Health remains available during backend setup; no gateway is advertised.
  }
  res.json({
    service: "ultron-vpn-control-plane",
    status: "ok",
    stage: "gateway-agent-control",
    gatewayConfigured,
    note: "A gateway is considered available only after an enrolled agent reports healthy."
  });
});

// Device and server operations remain delegated to the authenticated Supabase Edge Functions.
app.get("/v1/devices", requireUser, async (req, res) => {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/vpn-devices`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${req.userToken}` }
    });
    res.status(response.status).send(await response.text());
  } catch { fail(res, 503, "device_service_unavailable"); }
});

app.post("/v1/devices", requireUser, async (req, res) => {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/vpn-devices`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${req.userToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });
    res.status(response.status).send(await response.text());
  } catch { fail(res, 503, "device_service_unavailable"); }
});

app.delete("/v1/devices", requireUser, async (req, res) => {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/vpn-devices`, {
      method: "DELETE",
      headers: { apikey: anonKey, Authorization: `Bearer ${req.userToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: req.body?.device_id })
    });
    res.status(response.status).send(await response.text());
  } catch { fail(res, 503, "device_service_unavailable"); }
});

app.get("/v1/servers", requireUser, async (req, res) => {
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/vpn-catalog`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${req.userToken}` }
    });
    res.status(response.status).send(await response.text());
  } catch { fail(res, 503, "catalog_service_unavailable"); }
});

// Admin-only registration. This records a gateway and issues a one-time agent token;
// it does NOT create or rent a VPS or install WireGuard on one.
app.post("/v1/admin/gateways", requireUser, requireAdmin, async (req, res) => {
  const { name, country_code, country_name, city, endpoint_host, endpoint_port = 51820, wireguard_public_key } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
      typeof country_code !== "string" || !/^[A-Za-z]{2}$/.test(country_code) ||
      typeof country_name !== "string" || !country_name.trim() ||
      typeof endpoint_host !== "string" || !endpoint_host.trim() ||
      !Number.isInteger(endpoint_port) || endpoint_port < 1 || endpoint_port > 65535 ||
      typeof wireguard_public_key !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(wireguard_public_key)) {
    return fail(res, 400, "invalid_gateway_details");
  }

  try {
    const [server] = await supabaseRest("vpn_servers", {
      method: "POST",
      body: {
        name: name.trim(), country_code: country_code.toUpperCase(), country_name: country_name.trim(),
        city: typeof city === "string" ? city.trim() : null,
        endpoint_host: endpoint_host.trim(), endpoint_port, wireguard_public_key,
        status: "provisioning"
      }
    });
    const agentToken = `uvpn_agent_${randomBytes(32).toString("base64url")}`;
    await supabaseRest("vpn_gateway_agents", {
      method: "POST",
      body: { server_id: server.id, token_hash: sha256(agentToken), status: "pending" }
    });
    res.status(201).json({
      server: { id: server.id, name: server.name, status: server.status },
      agent_token: agentToken,
      token_notice: "Store this token securely. It is shown once and cannot be recovered.",
      next_step: "Install the restricted ULTRON gateway agent on the VPS and enroll it with this token."
    });
  } catch {
    fail(res, 503, "gateway_registration_failed");
  }
});

// Tunnel preparation queues a public-key-only peer operation. The client private key never leaves the device.
app.post("/v1/tunnels/prepare", requireUser, async (req, res) => {
  const { device_id, server_id } = req.body || {};
  if (typeof device_id !== "string" || typeof server_id !== "string") return fail(res, 400, "invalid_tunnel_request");
  try {
    const devices = await supabaseRest(`vpn_devices?id=eq.${encodeURIComponent(device_id)}&user_id=eq.${encodeURIComponent(req.user.id)}&revoked_at=is.null&select=id,wireguard_public_key`);
    if (!devices?.length) return fail(res, 404, "active_device_not_found");
    const freshnessCutoff = encodeURIComponent(new Date(Date.now() - 90_000).toISOString());
    const servers = await supabaseRest(`vpn_servers?id=eq.${encodeURIComponent(server_id)}&status=eq.online&last_health_check_at=gte.${freshnessCutoff}&select=id,name`);
    if (!servers?.length) return fail(res, 409, "gateway_not_online");
    const [job] = await supabaseRest("vpn_gateway_jobs", {
      method: "POST",
      body: {
        server_id, device_id, job_type: "peer_add",
        payload: { wireguard_public_key: devices[0].wireguard_public_key }
      }
    });
    res.status(202).json({
      status: "provisioning",
      job_id: job.id,
      message: "The gateway has been asked to add this device. No tunnel is active yet."
    });
  } catch { fail(res, 503, "tunnel_provisioning_unavailable"); }
});

app.get("/v1/tunnels/jobs/:jobId", requireUser, async (req, res) => {
  try {
    const jobs = await supabaseRest(`vpn_gateway_jobs?id=eq.${encodeURIComponent(req.params.jobId)}&select=id,server_id,device_id,status,result_data,error_code,created_at,completed_at`);
    if (!jobs?.length) return fail(res, 404, "job_not_found");
    const job = jobs[0];
    const devices = await supabaseRest(`vpn_devices?id=eq.${encodeURIComponent(job.device_id)}&user_id=eq.${encodeURIComponent(req.user.id)}&revoked_at=is.null&select=id`);
    if (!devices?.length) return fail(res, 404, "job_not_found");
    const servers = await supabaseRest(`vpn_servers?id=eq.${encodeURIComponent(job.server_id)}&select=name,country_code,country_name,endpoint_host,endpoint_port,wireguard_public_key,status`);
    if (!servers?.length) return fail(res, 404, "gateway_not_found");
    res.json({
      job: {
        id: job.id, status: job.status, error_code: job.error_code,
        created_at: job.created_at, completed_at: job.completed_at
      },
      tunnel: job.status === "completed" ? {
        assigned_ipv4: job.result_data?.assigned_ipv4 || null,
        server: servers[0]
      } : null,
      notice: job.status === "completed"
        ? "Peer provisioning completed. Build the client configuration locally using the private key stored on this device."
        : "Tunnel provisioning is not complete. Do not connect yet."
    });
  } catch { fail(res, 503, "tunnel_job_unavailable"); }
});

app.get("/v1/agent/jobs/next", requireAgent, async (req, res) => {
  try {
    const jobs = await supabaseRest(`vpn_gateway_jobs?server_id=eq.${req.agent.server_id}&status=eq.queued&order=created_at.asc&limit=1&select=id,job_type,payload,created_at`);
    if (!jobs?.length) return res.status(204).end();
    const [claimed] = await supabaseRest(`vpn_gateway_jobs?id=eq.${jobs[0].id}&status=eq.queued`, {
      method: "PATCH",
      body: { status: "running", attempts: 1, started_at: new Date().toISOString() }
    });
    if (!claimed) return res.status(204).end();
    res.json({ job: jobs[0] });
  } catch { fail(res, 503, "job_queue_unavailable"); }
});

app.post("/v1/agent/jobs/:jobId/result", requireAgent, async (req, res) => {
  const { success, error_code } = req.body || {};
  if (typeof success !== "boolean") return fail(res, 400, "invalid_job_result");
  try {
    const rows = await supabaseRest(`vpn_gateway_jobs?id=eq.${encodeURIComponent(req.params.jobId)}&server_id=eq.${req.agent.server_id}&status=eq.running&select=id,job_type`);
    if (!rows?.length) return fail(res, 404, "job_not_found");
    const resultData = {};
    if (success && rows[0].job_type === "peer_add") {
      if (typeof req.body.assigned_ipv4 !== "string" || isIP(req.body.assigned_ipv4) !== 4) {
        return fail(res, 400, "valid_assigned_ipv4_required");
      }
      resultData.assigned_ipv4 = req.body.assigned_ipv4;
    }
    await supabaseRest(`vpn_gateway_jobs?id=eq.${encodeURIComponent(req.params.jobId)}&server_id=eq.${req.agent.server_id}&status=eq.running`, {
      method: "PATCH",
      body: {
        status: success ? "completed" : "failed",
        result_data: resultData,
        error_code: success ? null : (typeof error_code === "string" ? error_code.slice(0, 80) : "gateway_operation_failed"),
        completed_at: new Date().toISOString()
      }
    });
    res.json({ accepted: true });
  } catch { fail(res, 503, "job_result_unavailable"); }
});

app.post("/v1/agent/heartbeat", requireAgent, async (req, res) => {
  const checks = req.body || {};
  const hasProbe = typeof checks.wireguard_interface_up === "boolean" &&
    typeof checks.udp_reachable === "boolean" &&
    typeof checks.egress_probe_ok === "boolean";
  if (!hasProbe) return fail(res, 400, "health_probe_results_required");
  const healthy = checks.wireguard_interface_up && checks.udp_reachable && checks.egress_probe_ok;
  try {
    await supabaseRest(`vpn_gateway_agents?id=eq.${req.agent.id}`, {
      method: "PATCH",
      body: {
        status: "online",
        last_seen_at: new Date().toISOString(),
        agent_version: String(checks.agent_version || "").slice(0, 40) || null
      }
    });
    await supabaseRest(`vpn_servers?id=eq.${req.agent.server_id}`, {
      method: "PATCH",
      body: {
        status: healthy ? "online" : "degraded",
        last_health_check_at: new Date().toISOString()
      }
    });
    res.json({ accepted: true, gateway_status: healthy ? "online" : "degraded" });
  } catch { fail(res, 503, "heartbeat_unavailable"); }
});


const VOICE_EVENTS = {
  connecting: "Establishing your secure route. Give me a moment. I will confirm when the tunnel is active and the network checks are complete.",
  user_disconnected: "You have disconnected ULTRON VPN. Your internet traffic is no longer routed through the ULTRON tunnel. Your call.",
  tunnel_lost: "The VPN tunnel has dropped. I cannot currently confirm your protection. Keep sensitive activity on hold while the connection is restored.",
  vpn_unavailable: "I cannot protect this connection yet. No ULTRON gateway is available. I am not going to pretend otherwise.",
  gateway_switching: "I am moving your connection to another gateway. Hold on while I re-establish the tunnel and verify the route."
};

app.post("/v1/assistant/voice-event", requireUser, async (req, res) => {
  const event = req.body?.event;
  const spokenText = VOICE_EVENTS[event];
  if (!spokenText) return fail(res, 400, "unsupported_voice_event");
  const base = process.env.SONIVOX_BASE_URL || "https://sonivox.onrender.com";
  const apiKey = process.env.SONIVOX_API_KEY;
  let parsed;
  try { parsed = new URL(base); } catch { return fail(res, 503, "sonivox_not_configured"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== "sonivox.onrender.com" || !apiKey) {
    return fail(res, 503, "sonivox_not_configured");
  }
  try {
    const response = await fetch("https://sonivox.onrender.com/v1/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: spokenText, lang: "eng" })
    });
    if (!response.ok) return fail(res, 502, "sonivox_synthesis_failed");
    const audio = await response.json();
    if (typeof audio.audio_url !== "string" || !audio.audio_url.startsWith("https://")) {
      return fail(res, 502, "sonivox_invalid_response");
    }
    res.json({ event, text: spokenText, audio_url: audio.audio_url, metadata: audio.metadata || null });
  } catch {
    fail(res, 502, "sonivox_unavailable");
  }
});

app.use((_request, response) => fail(response, 404, "not_found"));

app.listen(port, "0.0.0.0", () => {
  console.log(`ULTRON VPN API listening on ${port}`);
});
