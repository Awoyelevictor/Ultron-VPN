# ULTRON VPN control-plane API

Node.js 22 / Express 5 control plane. It is not a VPN data plane and must never be hosted on the VPN gateway itself.

## Environment

Copy `.env.example` to a private deployment environment:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY` — used only to validate user JWTs and invoke authenticated Edge Functions. The legacy `SUPABASE_ANON_KEY` is accepted as a fallback.
- `SUPABASE_SERVICE_ROLE_KEY` — server-side database access only. Never expose to Flutter, logs, or public source.
- `ULTRON_ADMIN_USER_IDS` — explicit comma-separated Supabase Auth UUID allowlist for gateway registration.
- `SONIVOX_BASE_URL` and `SONIVOX_API_KEY` — backend-only; requests are restricted to `https://sonivox.onrender.com`.

## User endpoints

- `GET /v1/devices` — list the caller's registered devices.
- `POST /v1/devices` — register a device public key.
- `DELETE /v1/devices` — revoke a device using `device_id`; cancels queued peer-add jobs and queues peer removal on gateways where the peer was installed. Removal completes when each gateway agent checks in.
- `GET /v1/servers` — list online/degraded gateways.
- `POST /v1/assistant/voice-event` — synthesize an allowlisted ULTRON connection event using the private SONIVOX API key.
- `POST /v1/tunnels/prepare` — enqueue a peer-add job for an active owned device and an online gateway. Returns HTTP 202; this does not mean the tunnel is connected.
- `GET /v1/tunnels/jobs/:jobId` — read the caller-owned provisioning job; completed jobs return public gateway details and the assigned client IPv4 address.

All user routes require a valid Supabase access token in `Authorization: Bearer <JWT>`.

## Gateway administration and agent protocol

- `POST /v1/admin/gateways` — admin allowlist only. Creates a gateway record and returns a one-time `uvpn_agent_` token. It does not rent a VPS or install WireGuard.
- `POST /v1/agent/heartbeat` — agent token required. Must report boolean results for `wireguard_interface_up`, `udp_reachable`, and `egress_probe_ok`. A gateway is marked online only when all three are true.
- `GET /v1/agent/jobs/next` — returns one queued peer operation.
- `POST /v1/agent/jobs/:jobId/result` — reports a restricted job result.

Agent tokens are stored as SHA-256 hashes. The job payload supports only predefined job types and public peer keys; never execute arbitrary shell commands from job payloads. An initial restricted Ubuntu agent is committed. It validates public keys, performs fixed peer operations without a shell, and persists peer assignments. It still requires independent security review, operational tests, and a real external UDP probe before deployment.

## ULTRON voice personality

The voice-event endpoint uses a fixed allowlist of lifecycle phrases. It does not accept arbitrary user-supplied text, and it intentionally has no “connected” event yet: that announcement must wait for measured tunnel and network verification. SONIVOX credentials never leave the backend.

## Important implementation boundary

The API supports device registration, gateway registration, health reporting, peer-job queuing, job results, and a local client-configuration handoff. The gateway agent assigns IPv4 peer addresses. The system still does not compose a complete WireGuard client configuration, install WireGuard on a VPS, configure forwarding/firewall/NAT/DNS/IPv6, or prove end-to-end connectivity. The Android Connect action must remain unavailable until those steps and security tests are complete.
