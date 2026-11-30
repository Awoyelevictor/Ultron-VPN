# Security and Privacy Model

## Data minimization

- Anonymous-first identity; do not require an email address for basic use.
- Store only device and operational metadata needed for device revocation, abuse prevention and service reliability.
- Do not collect browsing history, destination URLs, packet payloads or DNS query history.
- Publish clear retention periods before launch. Do not claim a no-logs audit until an independent audit has actually occurred.

## Key management

- Generate WireGuard private keys on the device.
- Never upload private keys to Supabase, the API, logs, analytics or support tooling.
- Store private keys in OS-backed encrypted local storage; the Android client uses `flutter_secure_storage` with Android Keystore-backed encryption and disables Android backup.
- Store public keys and device identifiers only where needed.
- Protect gateway private keys with host-level permissions and secret-management controls.
- Device revocation cancels queued peer-add work and queues peer removal on every gateway where a peer was installed. Cleanup is asynchronous while a gateway agent is offline; do not represent it as complete until the gateway reports the removal job result.
- Rotate/revoke device peers when a device is removed or compromised.

## Tunnel safety

- Use the established WireGuard implementation and standard cryptographic primitives.
- Route IPv4 and IPv6 through the tunnel, or explicitly block unsupported IPv6 traffic.
- Configure DNS to use the intended protected resolver.
- Implement and test Android always-on/lockdown behavior where supported.
- Fail closed when the user has explicitly enabled a kill switch.
- Test DNS leaks, IPv6 leaks, reconnects, sleep/wake, network switching and gateway failure.

## API and database

- Enforce Supabase RLS for user-owned data.
- Keep service-role and gateway provisioning credentials server-side.
- Validate device platform, public-key format, request size and ownership on every mutation.
- Rate-limit registration, provisioning and sensitive operations.
- Use least privilege for gateway agents; never expose a general-purpose root shell through an API.
- Avoid logging tokens, private configuration, IP-to-destination associations or secrets.

## Assistant safety

- The assistant may explain measured state and recommend changes.
- It must distinguish measured facts from estimates and recommendations.
- It cannot silently disable protection, export credentials, revoke devices or change sensitive account settings.
- Voice/background listening must be opt-in, visibly indicated and easy to disable.
- Critical security warnings remain visible even when voice announcements are muted.

## Claims discipline

Do not say "encrypted", "protected", "verified", "anonymous", "no logs", "threat blocked" or "secure" as a measured status unless the relevant implementation and test support that exact claim. A VPN can reduce exposure on untrusted networks; it does not make a user invulnerable or guarantee anonymity.
