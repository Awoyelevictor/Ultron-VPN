-- ULTRON VPN foundation.
-- Recreates only VPN-owned objects; it does not modify existing ULTRON or SONIVOX data.

create table public.vpn_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_name text not null,
  platform text not null,
  wireguard_public_key text not null unique,
  app_version text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  constraint vpn_devices_device_name_check check (char_length(device_name) between 1 and 80),
  constraint vpn_devices_platform_check check (platform in ('android','ios','windows','macos','linux')),
  constraint vpn_devices_public_key_format check (wireguard_public_key ~ '^[A-Za-z0-9+/]{43}=$')
);

create index vpn_devices_user_created_idx
  on public.vpn_devices (user_id, created_at desc);
create index vpn_devices_active_idx
  on public.vpn_devices (user_id)
  where revoked_at is null;

create table public.vpn_servers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country_code char(2) not null,
  country_name text not null,
  city text,
  region text,
  endpoint_host text not null,
  endpoint_port integer not null default 51820,
  wireguard_public_key text not null,
  status text not null default 'offline',
  load_percent smallint,
  last_health_check_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vpn_servers_name_check check (char_length(name) between 1 and 80),
  constraint vpn_servers_endpoint_port_check check (endpoint_port between 1 and 65535),
  constraint vpn_servers_load_percent_check check (load_percent between 0 and 100),
  constraint vpn_servers_status_check check (status in ('provisioning','online','degraded','offline','maintenance'))
);

create index vpn_servers_catalog_idx
  on public.vpn_servers (status, country_code, name);

alter table public.vpn_devices enable row level security;
alter table public.vpn_servers enable row level security;

grant select, insert on public.vpn_devices to authenticated;
grant select on public.vpn_servers to authenticated;

create policy "Users can view their own VPN devices"
  on public.vpn_devices for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can register their own VPN devices"
  on public.vpn_devices for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own VPN devices"
  on public.vpn_devices for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Authenticated users can view available VPN servers"
  on public.vpn_servers for select to authenticated
  using (status in ('online','degraded'));

comment on table public.vpn_devices is
  'Client device registry. WireGuard private keys must remain on the client device.';
comment on column public.vpn_devices.wireguard_public_key is
  'Public key only; never store a WireGuard private key in the database.';
