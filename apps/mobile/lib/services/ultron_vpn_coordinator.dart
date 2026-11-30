import 'dart:async';

import 'ultron_voice_client.dart';
import 'wireguard_controller.dart';

/// Coordinates tunnel actions with ULTRON's event-driven voice.
///
/// A "connected" announcement is intentionally absent until independent
/// handshake, DNS, IPv6 and egress checks are implemented.
class UltronVpnCoordinator {
  UltronVpnCoordinator({
    required this.wireGuard,
    required this.voice,
  });

  final WireGuardController wireGuard;
  final UltronVoiceClient voice;

  Future<void> connect(String localWireGuardConfig) async {
    unawaited(_announce('connecting'));
    await wireGuard.connect(localWireGuardConfig);
  }

  Future<void> disconnectByUser() async {
    await wireGuard.disconnect();
    unawaited(_announce('user_disconnected'));
  }

  Future<void> tunnelLost() async {
    unawaited(_announce('tunnel_lost'));
  }

  Future<void> gatewaySwitching() async {
    unawaited(_announce('gateway_switching'));
  }

  Future<void> _announce(String event) async {
    try {
      await voice.announce(event).timeout(const Duration(seconds: 6));
    } catch (_) {
      // Voice is additive; it must never block a security-critical tunnel action.
    }
  }
}
