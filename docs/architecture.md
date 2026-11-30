# ULTRON VPN Architecture

## System boundaries

### Client
Flutter provides the shared UI and product experience. Android is the first target.

- Android tunnel: Android `VpnService` with the official WireGuard userspace implementation.
- iOS: Network Extension Packet Tunnel Provider with WireGuardKit; requires Apple signing and entitlement approval.
- Windows: supported WireGuard service integration.
- The client generates and retains its WireGuard private key locally.
- The client sends only the public key to the control plane.
- Tunnel state shown in the UI must come from the platform tunnel implementation, not a local optimistic flag.

### Control plane
Node.js/Express is responsible for authenticated application APIs, device lifecycle, gateway catalogue, configuration orchestration, policy and assistant actions.

Supabase provides PostgreSQL, Auth and Edge Functions. RLS is mandatory for user-owned records. The control plane must not expose privileged credentials to clients.

### Data plane
Each gateway is a separately managed Linux host running WireGuard, IP forwarding, firewall/NAT and a DNS resolver. Render and Vercel may host the API or dashboard; they are not VPN exit gateways.

The data plane must keep an established tunnel functioning during a temporary control-plane outage.

## Connection lifecycle

1. User chooses automatic routing or a manual country/server lock.
2. Client creates or loads its device keypair locally.
3. Client authenticates and registers its public key and device metadata.
4. Control plane selects a healthy eligible gateway using measured health and policy.
5. A restricted provisioning agent installs the peer on the gateway and returns a client configuration that contains no server private key.
6. Client starts the native WireGuard tunnel.
7. Client verifies tunnel state and performs connectivity/DNS/IPv6 checks.
8. UI reports protected only after the platform reports the tunnel active and required verification succeeds.
9. On disconnect/revocation, the peer is removed or rendered unusable according to the revocation policy.

## Routing

**NeuralRoute** ranks eligible gateways using latency, jitter, packet loss, load, bandwidth and health. Use hysteresis, minimum dwell time and cooldowns to avoid route flapping. Manual selection must override automatic selection until released.

**GhostRoute** is a later multi-hop feature. Entry and exit gateways must be independently operated where feasible. The entry sees the client IP; the exit sees destination traffic. This does not create perfect anonymity and must not be marketed as such.

## Assistant and voice

The assistant receives only the minimum event context needed: connection state, selected gateway metadata and aggregate network measurements. It must not receive raw packets, browsing history or DNS query history.

SONIVOX integration belongs behind the control-plane assistant service. Keep SONIVOX credentials server-side. Use deterministic event templates for connection lifecycle messages and an LLM only for contextual conversation. Sensitive actions require explicit confirmation.

## Resilience

- Existing tunnels should survive a temporary control-plane outage.
- A gateway marked unhealthy must not receive new sessions.
- A failed route change must preserve the existing working tunnel where safe.
- Never show a false connected/protected state.
- Keep an auditable event trail for administrative actions without collecting browsing activity.
