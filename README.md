# ULTRON VPN

**Intelligent Privacy Network** — a privacy-first VPN platform with an assistant that explains network state and helps users make informed decisions.

> Project status: **Early implementation**. The control-plane database and authenticated Edge Functions have been provisioned in the connected Supabase project. No VPN gateway is deployed yet, so the app must never report that a user is protected until a real tunnel is established and verified.

## Product pillars

- **ULTRON VPN** — secure internet access through WireGuard gateways.
- **ULTRON Mesh** — private connectivity between trusted devices.
- **ULTRON Intelligence** — route selection, diagnostics, threat intelligence and a permissioned assistant.

## Core principles

1. Privacy by default; anonymous-first onboarding.
2. WireGuard for the tunnel. Do not invent cryptography.
3. Generate private keys on-device. The control plane stores public keys only.
4. Fail closed when protection is required: DNS, IPv6 and kill-switch behavior must be tested.
5. Separate the control plane from the VPN data plane.
6. AI receives minimal connection context, never browsing history, raw packets or DNS query history.
7. Never claim a tunnel, encryption check, gateway health check or threat detection succeeded unless it was actually measured.
8. Free-first development. No paid infrastructure is provisioned without explicit approval.

## Repository layout

```
apps/
  mobile/                 Flutter client (Android-first)
services/
  api/                    Node.js control-plane API
  gateway-agent/          Restricted Ubuntu WireGuard peer agent
docs/
  architecture.md
  security-model.md
  roadmap.md
supabase/
  migrations/             Versioned database schema
  functions/              Edge Function source
```

## Current backend foundation

The connected Supabase project already contains the VPN-specific foundation:

- `vpn_devices` — device registrations and WireGuard public keys, with row-level security.
- `vpn_servers` — gateway catalogue, readable by authenticated clients for online/degraded entries.
- `vpn-catalog` Edge Function — authenticated gateway catalogue.
- `vpn-devices` Edge Function — authenticated device list/register/revoke operations; revocation queues gateway peer cleanup.
- `vpn_gateway_agents` and `vpn_gateway_jobs` — private service-role-only gateway agent credentials and peer-operation queue.

The matching source and deployment instructions are maintained in this repository. The Flutter client uses anonymous Supabase sessions and encrypted local storage; enable Anonymous Sign-Ins in Supabase Auth before running it. A free-tier Render blueprint is included, but the API has not been deployed because its server-side secrets are not configured. The gateway agent accepts only fixed peer operations and deliberately reports degraded health until an independent UDP reachability probe exists. Never commit Supabase service-role keys, SONIVOX credentials, WireGuard private keys, or gateway private configuration.

## Development status

| Area | Status |
|---|---|
| Repository foundation | Initial source and CI committed; CI execution pending |
| Supabase VPN schema and Edge Functions | Source committed; deployed schema/functions verified; JWT integration tests pending |
| Node control-plane API | Authenticated device, gateway, peer-job and SONIVOX event endpoints committed; integration tests pending |
| Flutter Android client | Official WireGuard backend, local key generation, encrypted key storage, lockdown controls and SONIVOX playback bridge committed; build verification pending |
| WireGuard gateway | Not deployed |
| End-to-end tunnel and leak tests | Not run |
| SONIVOX assistant voice | Backend event phrases and Flutter playback client committed; credential and synthesis tests pending |

## First real release milestone

An Android device connects to a controlled WireGuard gateway; the public egress IP changes; DNS and IPv6 leak tests pass; and kill-switch behavior is verified. Until then, the product must clearly show **No VPN gateway configured**.

See [Architecture](docs/architecture.md), [Security Model](docs/security-model.md), and [Roadmap](docs/roadmap.md).
