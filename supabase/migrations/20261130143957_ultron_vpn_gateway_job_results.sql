alter table public.vpn_gateway_jobs
  add column result_data jsonb not null default '{}'::jsonb;

comment on column public.vpn_gateway_jobs.result_data is
  'Sanitized operation result such as assigned tunnel address; must never contain private keys or secrets.';
