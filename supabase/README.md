# Supabase VPN Backend

The connected Supabase project has the ULTRON VPN schema and authenticated Edge Functions provisioned. Reproducible source is stored in this directory.

## Database objects

- `public.vpn_devices` — user-owned device records and WireGuard public keys.
- `public.vpn_servers` — public gateway catalogue and measured health state.
- `public.vpn_gateway_agents` — private gateway agent token hashes; service-role access only.
- `public.vpn_gateway_jobs` — restricted peer-operation queue and sanitized results; service-role access only.

## Migrations

- `20261130142251_ultron_vpn_foundation.sql`
- `20261130142417_ultron_vpn_device_key_hardening.sql`
- `20261130143745_ultron_vpn_gateway_control.sql`
- `20261130143957_ultron_vpn_gateway_job_results.sql`

These versions are present in the connected project's migration history. Do not run destructive resets or recreate unrelated ULTRON/SONIVOX project data.

## Edge Functions

- `vpn-catalog` — authenticated gateway catalogue; filters out stale health reports.
- `vpn-devices` — authenticated device list/register/revoke. Revocation cancels queued peer-add work and queues peer removal for installed peers.

Both functions require JWT verification. The device revocation path uses the platform-provided `SUPABASE_SERVICE_ROLE_KEY` only after validating the caller's JWT and checking device ownership. The key must never be returned to clients or committed.

## Configuration and safety

- `config.toml` records JWT verification settings.
- Anonymous sign-in must be enabled in Supabase Authentication → Providers for the mobile app's anonymous-first onboarding.
- Service-role and gateway agent credentials are managed in backend environments, not committed here.
- Gateway agent/job tables intentionally have RLS enabled with no client policies; only the server-side service role can access them.
