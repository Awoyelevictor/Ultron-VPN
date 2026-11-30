# Supabase VPN Backend

The connected Supabase project already has the VPN foundation provisioned.

Existing objects:
- `public.vpn_devices`
- `public.vpn_servers`
- Edge Function `vpn-catalog` (JWT verification enabled)
- Edge Function `vpn-devices` (JWT verification enabled)

The migration source and function source should be checked into this directory so deployments are reproducible. The deployed database is authoritative for current state; do not run destructive resets or recreate existing project data.

Required secrets are managed in Supabase, not committed here. Never put service-role keys or gateway secrets in client code.
