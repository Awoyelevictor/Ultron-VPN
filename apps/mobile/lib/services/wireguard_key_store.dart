import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class WireGuardKeyPair {
  const WireGuardKeyPair({
    required this.privateKey,
    required this.publicKey,
  });

  final String privateKey;
  final String publicKey;
}

/// Generates keys through the official WireGuard crypto library and stores
/// the private key only in OS-backed encrypted storage.
class WireGuardKeyStore {
  WireGuardKeyStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const MethodChannel _channel = MethodChannel('ultron.vpn/wireguard');
  static const String _privateKeyName = 'wireguard.private.v1';
  static const String _publicKeyName = 'wireguard.public.v1';

  final FlutterSecureStorage _storage;

  Future<WireGuardKeyPair> loadOrCreate() async {
    final privateKey = await _storage.read(key: _privateKeyName);
    final publicKey = await _storage.read(key: _publicKeyName);
    if (privateKey != null && publicKey != null) {
      return WireGuardKeyPair(privateKey: privateKey, publicKey: publicKey);
    }

    final generated = await _channel.invokeMapMethod<String, String>(
      'generateKeyPair',
    );
    final newPrivateKey = generated?['privateKey'];
    final newPublicKey = generated?['publicKey'];
    if (newPrivateKey == null || newPublicKey == null) {
      throw StateError('WireGuard key generation failed.');
    }

    await _storage.write(key: _privateKeyName, value: newPrivateKey);
    await _storage.write(key: _publicKeyName, value: newPublicKey);
    return WireGuardKeyPair(
      privateKey: newPrivateKey,
      publicKey: newPublicKey,
    );
  }

  Future<void> delete() async {
    await _storage.delete(key: _privateKeyName);
    await _storage.delete(key: _publicKeyName);
  }
}
