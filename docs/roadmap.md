# Delivery Roadmap

## Phase 0 — Foundation
- [x] Create GitHub repository.
- [x] Provision VPN-specific Supabase tables and authenticated Edge Functions.
- [ ] Commit reproducible schema migrations and Edge Function source.
- [ ] Add Flutter and Node.js project scaffolds.
- [ ] Add CI, linting and automated tests.

## Phase 1 — First real gateway
- [ ] Select an affordable Ubuntu VPS only after budget approval.
- [ ] Configure WireGuard, forwarding, firewall/NAT and DNS.
- [ ] Build a restricted peer-provisioning agent.
- [ ] Add gateway health reporting and safe revocation.
- [ ] Verify that the gateway is reachable over UDP.

## Phase 2 — Android MVP
- [ ] Implement native WireGuard tunnel integration.
- [ ] Connect/disconnect and display real tunnel state.
- [ ] Add gateway catalogue and manual selection.
- [ ] Implement kill-switch/always-on guidance and safe failure.
- [ ] Test public egress IP, DNS and IPv6 behavior.

## Phase 3 — ULTRON Intelligence
- [ ] Add measured NeuralRoute scoring and route stability controls.
- [ ] Integrate SONIVOX through a server-side service.
- [ ] Add event-driven voice personality and accessible captions.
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
