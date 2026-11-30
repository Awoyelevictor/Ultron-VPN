# Delivery Roadmap

## Phase 0 — Foundation
- [x] Create GitHub repository.
- [x] Provision VPN-specific Supabase tables and authenticated Edge Functions.
- [x] Commit reproducible schema migrations and Edge Function source.
- [x] Add Flutter and Node.js project scaffolds.
- [x] Add CI workflow; automated build/test execution still pending.

## Phase 1 — First real gateway
- [ ] Select an affordable Ubuntu VPS only after budget approval; no paid gateway has been provisioned.
- [ ] Configure WireGuard, forwarding, firewall/NAT, DNS and IPv6 policy on a real gateway.
- [x] Build initial restricted peer-provisioning agent; independent review and live testing pending.
- [x] Add gateway health reporting and device revocation; peer revocation endpoint and external UDP probe pending.
- [ ] Deploy an independent external UDP probe and verify public reachability.

## Phase 2 — Android MVP
- [x] Implement native WireGuard tunnel integration through the official Android library.
- [x] Add native connect/disconnect and real tunnel-state bridge; live gateway testing pending.
- [x] Add authenticated gateway catalogue API and Flutter client; UI wiring pending.
- [x] Add Android lockdown status and system VPN settings bridge; device-level lockdown testing pending.
- [ ] Test public egress IP, DNS and IPv6 behavior.

## Phase 3 — ULTRON Intelligence
- [ ] Add measured NeuralRoute scoring and route stability controls.
- [x] Integrate SONIVOX through a server-side service; credentials and synthesis tests pending.
- [x] Add allowlisted lifecycle phrases and Flutter SONIVOX playback client; event wiring and captions pending.
- [ ] Add permissioned assistant commands and confirmations.

## Phase 4 — Differentiators
- [ ] ThreatShield DNS policy and blocklist updates.
- [ ] AutoGuard network rules.
- [ ] ULTRON Proof transparency dashboard.
- [ ] PanicLock with recovery safeguards.
- [ ] GhostRoute multi-hop only after single-hop security review.

## Phase 5 — Expansion and launch
- [ ] iOS Network Extension implementation and entitlement work.
- [ ] Windows client integration.
- [ ] External security assessment and privacy documentation.
- [ ] Monitoring, incident response and support processes.
- [ ] Free and paid tiers only after operating costs are understood.

## Release gate

The first public beta is not ready until a real Android tunnel works end-to-end, egress changes as expected, DNS and IPv6 leak tests pass, kill-switch behavior is verified, and the app never reports protection when the tunnel is down.
