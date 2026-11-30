# Android WireGuard integration

ULTRON embeds the official WireGuard Android tunnel library from Maven Central:

- Artifact: `com.wireguard.android:tunnel:1.0.20260102`
- Runtime: official `GoBackend` using the userspace WireGuard implementation
- Bridge: `ultron.vpn/wireguard` Flutter MethodChannel
- Android VPN consent: requested through `VpnService.prepare()`

The native bridge supports local key generation, `connect`, `disconnect`, `status`, and Android lockdown settings. `WireGuardKeyStore` persists the private key with `flutter_secure_storage` (Android Keystore-backed encrypted storage). It parses a local wg-quick configuration and passes it to the official backend. The Flutter caller must construct that configuration locally from the device's private key and authenticated gateway details. The private key must never be uploaded, logged, or returned by the control-plane API. Android backup is disabled so encrypted key material is not restored onto another device without its original Keystore key.

## Current limits

- No live gateway is registered or running yet.
- The control plane queues peer-add and peer-remove jobs; an initial restricted gateway agent is committed, but it still needs a real VPS, an external UDP probe, deployment and operational security review.
- The backend currently returns provisioning state, not a complete tunnel configuration. Do not wire the Connect button to fake or placeholder configuration.
- Android's Always-on VPN and “Block connections without VPN” lockdown setting must be tested on supported devices. The app cannot claim kill-switch protection merely because the tunnel state is UP.
- DNS and IPv6 protection require a full-tunnel configuration with both IPv4 and IPv6 default routes, a controlled resolver, and device-level leak tests.

## Anonymous authentication and local configuration

The app signs in anonymously through Supabase; no email or password is requested. Enable **Anonymous Sign-Ins** under Supabase Dashboard → Authentication → Providers before running the app. Session data is stored with `flutter_secure_storage`, not SharedPreferences.

Copy `dart-defines.example.json` to `dart-defines.local.json`, fill in the project publishable key and the deployed control-plane API URL, then keep the local file out of Git. The publishable key is intended for clients; never substitute the service-role or secret key.

## Build

From `apps/mobile`, run:

```sh
flutter pub get
flutter analyze
flutter test
flutter build apk --release --target-platform android-arm64 --dart-define-from-file=dart-defines.local.json
```

The generated `android/local.properties` is machine-specific and must not be committed. GitHub Actions builds an optimized ARM64 release-test APK on changes to `apps/mobile/` and uploads it as `ultron-vpn-android-arm64-release-test`. It is signed with the temporary debug key so it can be installed directly; it is not a production signing identity and must not be used for Play Store distribution.
