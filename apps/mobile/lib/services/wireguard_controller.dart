import 'package:flutter/services.dart';

/// Thin bridge to the official WireGuard Android userspace backend.
///
/// The caller must build the wg-quick configuration locally. The private key
/// must never be sent to the ULTRON API or persisted in cloud storage.
class WireGuardController {
  static const MethodChannel _channel = MethodChannel('ultron.vpn/wireguard');

  Future<void> connect(String localWireGuardConfig) async {
    if (localWireGuardConfig.trim().isEmpty) {
      throw ArgumentError.value(localWireGuardConfig, 'localWireGuardConfig');
    }
    await _channel.invokeMethod<Map<Object?, Object?>>(
      'connect',
      <String, Object?>{'config': localWireGuardConfig},
    );
  }

  Future<void> disconnect() async {
    await _channel.invokeMethod<Map<Object?, Object?>>('disconnect');
  }

  Future<bool> lockdownEnabled() async {
    return await _channel.invokeMethod<bool>('lockdownStatus') ?? false;
  }

  Future<void> openVpnSettings() async {
    await _channel.invokeMethod<bool>('openVpnSettings');
  }

  Future<String> state() async {
    final result = await _channel.invokeMapMethod<String, Object?>('status');
    return result?['state'] as String? ?? 'UNKNOWN';
  }
}
