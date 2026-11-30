# Flutter Client

Android-first Flutter application. Initialize the Flutter project in this directory with the stable Flutter SDK, then integrate the official WireGuard Android userspace implementation through a maintained platform channel/plugin.

Do not simulate a VPN connection in UI state. The connection screen must be driven by the native tunnel service. Until a gateway and tunnel integration exist, display a clear "No VPN gateway configured" state.

Keep private WireGuard keys in platform-protected local storage. Never send them to the API.
