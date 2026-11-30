import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';

/// Calls the ULTRON backend for allowlisted event phrases, then plays the
/// returned SONIVOX audio. The caller supplies the authenticated access token.
class UltronVoiceClient {
  UltronVoiceClient({
    required this.apiBaseUrl,
    required this.accessTokenProvider,
  });

  final String apiBaseUrl;
  final Future<String?> Function() accessTokenProvider;

  static const MethodChannel _channel = MethodChannel('ultron.vpn/voice');

  Future<void> announce(String event) async {
    final base = Uri.tryParse(apiBaseUrl);
    if (base == null || base.scheme != 'https' || base.host.isEmpty) {
      throw ArgumentError.value(apiBaseUrl, 'apiBaseUrl', 'HTTPS URL required');
    }

    final token = await accessTokenProvider();
    if (token == null || token.isEmpty) {
      throw StateError('An authenticated ULTRON session is required.');
    }

    final client = HttpClient();
    try {
      final request = await client.postUrl(
        base.replace(path: '${base.path.replaceFirst(RegExp(r'/$'), '')}/v1/assistant/voice-event'),
      );
      request.headers
        ..set(HttpHeaders.authorizationHeader, 'Bearer $token')
        ..contentType = ContentType.json;
      request.write(jsonEncode(<String, String>{'event': event}));

      final response = await request.close();
      final body = await response.transform(utf8.decoder).join();
      if (response.statusCode != HttpStatus.ok) {
        throw HttpException('ULTRON voice request failed (${response.statusCode}).');
      }

      final payload = jsonDecode(body) as Map<String, dynamic>;
      final audioUrl = payload['audio_url'];
      if (audioUrl is! String || !audioUrl.startsWith('https://')) {
        throw const FormatException('Invalid SONIVOX audio response.');
      }
      await _channel.invokeMethod<bool>(
        'playAudio',
        <String, Object?>{'url': audioUrl},
      );
    } finally {
      client.close(force: true);
    }
  }

  Future<void> stop() async {
    await _channel.invokeMethod<bool>('stopAudio');
  }
}
