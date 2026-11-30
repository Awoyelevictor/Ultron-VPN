# ULTRON VPN gateway agent

This is an early restricted agent for Ubuntu gateways. It polls the ULTRON control plane and performs only fixed WireGuard peer operations.

## Safety properties

- Uses Python standard library only.
- Invokes `/usr/bin/wg` with an argument array; never uses a shell.
- Accepts only `peer_add`, `peer_remove`, and `health_check`.
- Validates WireGuard public keys as canonical base64-encoded 32-byte keys.
- Allocates peer IPv4 addresses from a configured pool after inspecting existing WireGuard allowed IPs.
- Reserves the first usable pool address for the gateway and allocates client IPv4 addresses without collisions.
- Persists peer assignments atomically in the systemd-managed private state directory and restores them after agent restarts.
- Sends the assigned IPv4 address to the API; never handles a client private key.
- The systemd unit restricts filesystem access and capabilities to `CAP_NET_ADMIN`.

## Current health limitation

The agent deliberately reports `udp_reachable: false` because an independent external UDP probe has not yet been deployed. A locally listening UDP socket is not proof that the gateway is reachable from the public internet. The control plane therefore keeps the gateway degraded and will not allow tunnel preparation against it. Do not change this to true without a real external probe.

The egress probe checks the gateway's own HTTPS egress. It does not prove client traffic is routed correctly through the VPN.

## Installation outline

1. Provision an Ubuntu VPS with a public IPv4 address and reachable UDP port.
2. Install and configure WireGuard separately, including IP forwarding, firewall/NAT, DNS resolver and IPv6 policy.
3. Create a gateway through the admin API. Save the one-time agent token securely.
4. Install this agent under `/opt/ultron-vpn-agent`.
5. Create `/etc/ultron-vpn/agent.env` from `agent.env.example`, set the real API URL and token, then run `chmod 600 /etc/ultron-vpn/agent.env`.
6. Install the systemd unit, enable it, and inspect its journal.

The gateway setup and firewall must be reviewed independently before exposing the server. This agent is not yet a complete unattended VPS provisioner.
