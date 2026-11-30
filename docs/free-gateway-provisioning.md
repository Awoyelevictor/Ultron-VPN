# ULTRON first gateway — free-first provisioning runbook

This runbook prepares the first real WireGuard gateway. It does not create a cloud account, accept billing terms, provision a VM, or store credentials.

## Important status

- The ULTRON control plane is deployed, but its health endpoint currently reports `gatewayConfigured: false`.
- The gateway agent is implemented, but no gateway has been enrolled or independently UDP-probed.
- A compiled Android test APK is not evidence that a VPN tunnel is operational.
- Never display “Protected” until the tunnel, routing, DNS, IPv6 policy, and kill-switch tests pass.

## Free compute candidate: Oracle Cloud Always Free

Oracle's current Always Free Ampere A1 allowance is up to 3,000 OCPU-hours? No. Use the official quota shown in the account's home region before provisioning. The commonly documented allowance is 1,500 OCPU-hours and 9,000 GB-hours monthly (equivalent to 2 OCPUs and 12 GB RAM when continuously allocated). Always re-check the OCI console's current Always Free eligibility and quota; do not rely on old tutorials advertising 4 OCPUs / 24 GB.

Oracle may require payment-card verification to create an account. A temporary authorization hold may occur. Do not proceed if the user does not accept the verification step. Do not upgrade to Pay As You Go. Do not create resources marked as chargeable.

Always Free capacity is not guaranteed in every region or availability domain. If the console reports out of capacity, stop rather than switching to paid shapes. Oracle can reclaim idle compute under its published idle-instance policy; this is not a guaranteed permanent VPN host.

Official references:
- https://www.oracle.com/cloud/free/
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free.htm

## Provisioning gate — user must complete in OCI console

1. Create/sign in to one legitimate OCI account using accurate personal and billing details. Do not create duplicate accounts.
2. Select the home region and inspect its Always Free quotas and Ampere A1 capacity.
3. Create an Ubuntu ARM64 VM only if the shape and all selected resources are explicitly marked Always Free:
   - Ampere A1 Flex, no more than 2 OCPUs and 12 GB RAM in aggregate.
   - Boot volume and any block volume must fit the current Always Free storage quota.
   - Assign one public IPv4 address only if it is included in the free allocation displayed by OCI.
4. Before clicking Create, review the cost estimate and resource labels. Stop if any line item is chargeable or ambiguous.
5. Do not enable paid support, paid monitoring, paid backups, load balancers, NAT gateways, reserved capacity, or a paid upgrade.
6. Save the VM's public IPv4 address and SSH access securely. Never paste a private SSH key into chat or GitHub.

## Network security list / NSG

Allow only:
- TCP 22 from the user's current public IP for SSH administration (replace the source after the user's IP changes).
- UDP 51820 from 0.0.0.0/0 for WireGuard.
- Required outbound traffic for package updates, control-plane HTTPS, and DNS.

Do not expose the gateway-agent API or SSH to the entire internet. Do not add broad inbound TCP ranges. Host firewall rules must agree with the OCI NSG/security list.

## Host setup plan (after VM exists)

1. Patch Ubuntu and install WireGuard, Python 3, and required system packages.
2. Generate the gateway WireGuard private key on the VM; store it root-only (0600). Never send it to the API, app, chat, or repository.
3. Configure `wg0` with a dedicated VPN subnet, UDP 51820, IP forwarding, restrictive firewall rules, and NAT/masquerading.
4. Decide IPv6 explicitly. Until IPv6 is routed through the tunnel and tested, block IPv6 egress for VPN clients rather than leaking it outside the tunnel.
5. Configure a controlled DNS resolver reachable through the tunnel. Do not claim DNS leak protection before testing.
6. Install the ULTRON gateway agent from `services/gateway-agent` under a dedicated directory and systemd unit. Keep `/etc/ultron-vpn/agent.env` root-owned with mode 0600.
7. Create the gateway using the authenticated admin API. The one-time agent token must be stored only on the host; never commit it or paste it into chat.
8. Enroll the agent and confirm fresh heartbeats. Keep gateway status degraded until an independent external UDP probe confirms public reachability.
9. Run external UDP reachability checks, then provision a test peer and verify the handshake.
10. Verify a client egress IP change, DNS leak behavior, IPv6 leak behavior, reconnects, sleep/wake, network switching, gateway failure, and Android lockdown/kill-switch behavior.

## Acceptance criteria

The first gateway is not launch-ready until all are true:

- Agent heartbeat is fresh and the gateway is healthy.
- External UDP probe succeeds from outside the VM's network.
- WireGuard handshake timestamp advances for the test device.
- Client public egress IP is the gateway's IP, not the mobile/ISP IP.
- DNS queries use the intended resolver and do not leak to the ISP.
- IPv6 is tunneled or blocked without leakage.
- Kill-switch / lockdown behavior is verified on a real Android device.
- Failure and disconnect states are correctly reflected in the app.

## Rollback

If any test fails, disable the gateway in the control plane, revoke test peers, stop the agent, close UDP 51820 at the cloud firewall, and remove the VM only after confirming that no required evidence or state remains. Do not leave a VM running accidentally.

## No billing surprise rule

ULTRON's first gateway must remain within explicitly displayed Always Free quotas. If OCI requires a paid upgrade, paid shape, or paid add-on to continue, stop and report the blocker. Do not create or upgrade resources automatically.
