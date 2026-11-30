import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") {
    return Response.json({ error: "method_not_allowed" }, { status: 405, headers: corsHeaders });
  }

  const authorization = req.headers.get("Authorization");
  if (!authorization) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) {
    return Response.json({ error: "service_not_configured" }, { status: 503, headers: corsHeaders });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: corsHeaders });
  }

  const freshnessCutoff = new Date(Date.now() - 90_000).toISOString();
  const { data, error } = await supabase
    .from("vpn_servers")
    .select("id,name,country_code,country_name,city,region,endpoint_host,endpoint_port,wireguard_public_key,status,load_percent,last_health_check_at")
    .in("status", ["online", "degraded"])
    .gte("last_health_check_at", freshnessCutoff)
    .order("country_code", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return Response.json({ error: "catalog_unavailable" }, { status: 503, headers: corsHeaders });
  }

  return Response.json({
    product: "ULTRON VPN",
    status: "catalog_ready",
    server_count: data.length,
    servers: data,
    notice: data.length === 0
      ? "No VPN gateways are deployed yet. The VPN is not ready to connect."
      : undefined,
  }, { headers: { ...corsHeaders, "Cache-Control": "no-store" } });
});
