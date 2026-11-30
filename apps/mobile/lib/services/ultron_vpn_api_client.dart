import 'dart:convert';
import 'dart:io';

import 'wireguard_key_store.dart';

/// Authenticated ULTRON VPN control-plane client.
///
/// Authentication is injected so the app can use its Supabase session
/// without embedding service credentials in the APK.
class UltronVpnApiClient {
  UltronVpnApiClient({
    required this.apiBaseUrl,
    required this.accessTokenProvider,
    required this.keyStore,
  });

  final String apiBaseUrl;
  final Future<String?> Function() accessTokenProvider;
  final WireGuardKeyStore keyStore;

  Uri get _base {
    final uri = Uri.tryParse(apiBaseUrl);
    if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) {
      throw ArgumentError.value(apiBaseUrl, 'apiBaseUrl', 'HTTPS URL required');
    }
    return uri;
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, Object?>? body,
  }) async {
    final token = await accessTokenProvider();
    if (token == null || token.isEmpty) {
      throw StateError('An authenticated ULTRON session is required.');
    }

    final base = _base;
    final prefix = base.path.replaceFirst(RegExp(r'/$'), '');
    final uri = base.replace(path: '$prefix$path');
    final client = HttpClient();
    try {
      final request = await client.openUrl(method, uri);
      request.headers
        ..set(HttpHeaders.authorizationHeader, 'Bearer $token')
        ..set(HttpHeaders.acceptHeader, 'application/json')
        ..contentType = ContentType.json;
      if (body != null) request.write(jsonEncode(body));

      final response = await request.close();
      final responseText = await response.transform(utf8.decoder).join();
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw HttpException('ULTRON API request failed (${response.statusCode}).');
      }
      if (responseText.isEmpty) return <String, dynamic>{};
      return jsonDecode(responseText) as Map<String, dynamic>;
    } finally {
      client.close(force: true);
    }
  }

  Future<Map<String, dynamic>> listServers() => _send('GET', '/v1/servers');

  Future<Map<String, dynamic>> listDevices() => _send('GET', '/v1/devices');

  Future<Map<String, dynamic>> registerThisDevice({
    required String deviceName,
    required String platform,
    String? appVersion,
  }) async {
    final keys = await keyStore.loadOrCreate();
    return _send('POST', '/v1/devices', body: <String, Object?>{
      'device_name': deviceName,
      'platform': platform,
      'wireguard_public_key': keys.publicKey,
      'app_version': appVersion,
    });
  }

  Future<Map<String, dynamic>> prepareTunnel({
    required String deviceId,
    required String serverId,
  }) {
    return _send('POST', '/v1/tunnels/prepare', body: <String, Object?>{
      'device_id': deviceId,
      'server_id': serverId,
    });
  }

  Future<Map<String, dynamic>> tunnelJob(String jobId) {
    return _send('GET', '/v1/tunnels/jobs/${Uri.encodeComponent(jobId)}');
  }
}
