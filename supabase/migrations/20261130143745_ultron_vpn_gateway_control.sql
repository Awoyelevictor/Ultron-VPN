-- Private control-plane records for gateway agents and peer provisioning.
-- No authenticated/anon grants are added; only the trusted API service role accesses these tables.

create table public.vpn_gateway_agents (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null unique references public.vpn_servers(id) on delete cascade,
  token_hash text not null unique,
  agent_version text,
  status text not null default 'pending',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  constraint vpn_gateway_agents_token_hash_check check (token_hash ~ '^[a-f0-9]{64}$'),
  constraint vpn_gateway_agents_status_check check (status in ('pending','online','offline','disabled'))
);

create table public.vpn_gateway_jobs (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.vpn_servers(id) on delete cascade,
  device_id uuid references public.vpn_devices(id) on delete set null,
  job_type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  attempts integer not null default 0,
  error_code text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  constraint vpn_gateway_jobs_type_check check (job_type in ('peer_add','peer_remove','health_check')),
  constraint vpn_gateway_jobs_status_check check (status in ('queued','running','completed','failed','cancelled')),
  constraint vpn_gateway_jobs_attempts_check check (attempts between 0 and 20)
);

create index vpn_gateway_jobs_queue_idx
  on public.vpn_gateway_jobs (server_id, status, created_at)
  where status in ('queued','running');
create index vpn_gateway_jobs_device_idx
  on public.vpn_gateway_jobs (device_id, created_at desc);

alter table public.vpn_gateway_agents enable row level security;
alter table public.vpn_gateway_jobs enable row level security;

revoke all on public.vpn_gateway_agents from anon, authenticated;
revoke all on public.vpn_gateway_jobs from anon, authenticated;

comment on table public.vpn_gateway_agents is
  'Gateway agent credentials are stored as SHA-256 hashes; plaintext tokens are returned only once at enrollment.';
comment on table public.vpn_gateway_jobs is
  'Restricted gateway command queue. Payloads contain public keys only, never client private keys or arbitrary shell commands.';
