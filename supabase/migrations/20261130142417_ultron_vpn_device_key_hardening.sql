-- Do not allow clients to rewrite ownership, platform, or WireGuard public keys.
revoke update on table public.vpn_devices from authenticated;
grant update (device_name, app_version, last_seen_at, revoked_at)
  on table public.vpn_devices to authenticated;
