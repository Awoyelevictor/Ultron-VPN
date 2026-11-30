import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'services/secure_supabase_storage.dart';

const _supabaseUrl = String.fromEnvironment('SUPABASE_URL');
const _supabasePublishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  var anonymousSessionReady = false;
  var authStatus = 'Backend configuration is missing.';

  if (_supabaseUrl.isNotEmpty && _supabasePublishableKey.isNotEmpty) {
    try {
      await Supabase.initialize(
        url: _supabaseUrl,
        publishableKey: _supabasePublishableKey,
        authOptions: FlutterAuthClientOptions(
          localStorage: SecureSupabaseLocalStorage(),
        ),
      );
      if (Supabase.instance.client.auth.currentSession == null) {
        await Supabase.instance.client.auth.signInAnonymously();
      }
      anonymousSessionReady = Supabase.instance.client.auth.currentSession != null;
      authStatus = anonymousSessionReady
          ? 'Anonymous session ready'
          : 'Anonymous session unavailable';
    } catch (_) {
      authStatus = 'Anonymous sign-in unavailable. Check Auth settings and network.';
    }
  }

  runApp(UltronVpnApp(
    anonymousSessionReady: anonymousSessionReady,
    authStatus: authStatus,
  ));
}

class UltronVpnApp extends StatelessWidget {
  const UltronVpnApp({
    super.key,
    this.anonymousSessionReady = false,
    this.authStatus = 'Backend configuration is missing.',
  });

  final bool anonymousSessionReady;
  final String authStatus;

  @override
  Widget build(BuildContext context) {
    const background = Color(0xFF080B12);
    const surface = Color(0xFF111827);
    const accent = Color(0xFFFF3434);

    return MaterialApp(
      title: 'ULTRON VPN',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: background,
        colorScheme: ColorScheme.fromSeed(
          seedColor: accent,
          brightness: Brightness.dark,
          surface: surface,
        ),
        useMaterial3: true,
      ),
      home: ConnectionHome(
        anonymousSessionReady: anonymousSessionReady,
        authStatus: authStatus,
      ),
    );
  }
}

class ConnectionHome extends StatelessWidget {
  const ConnectionHome({
    super.key,
    required this.anonymousSessionReady,
    required this.authStatus,
  });

  final bool anonymousSessionReady;
  final String authStatus;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'ULTRON',
          style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 3),
        ),
        centerTitle: true,
        backgroundColor: Colors.transparent,
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Spacer(),
              const Icon(Icons.shield_outlined, size: 92, color: Color(0xFFFF3434)),
              const SizedBox(height: 22),
              const Text(
                'Your privacy.\nUnder your control.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 29, height: 1.15, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 14),
              Text(
                'ULTRON is being initialized. No VPN gateway is configured yet.',
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.white.withValues(alpha: 0.68), height: 1.5),
              ),
              const SizedBox(height: 32),
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: const Color(0xFF111827),
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFF293244)),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.info_outline, color: Color(0xFFFFB547)),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'Not protected — gateway not configured',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Text(
                authStatus,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  color: anonymousSessionReady
                      ? const Color(0xFF72D6A2)
                      : Colors.white.withValues(alpha: 0.55),
                ),
              ),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: null,
                icon: const Icon(Icons.power_settings_new),
                label: const Text('CONNECTING UNAVAILABLE'),
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(54),
                  backgroundColor: const Color(0xFFFF3434),
                  disabledBackgroundColor: const Color(0xFF54252B),
                  foregroundColor: Colors.white,
                  disabledForegroundColor: Colors.white70,
                ),
              ),
              const Spacer(),
              Text(
                'INTELLIGENT PRIVACY NETWORK  •  FOUNDATION BUILD',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10,
                  letterSpacing: 1.1,
                  color: Colors.white.withValues(alpha: 0.42),
                ),
              ),
              const SizedBox(height: 12),
            ],
          ),
        ),
      ),
    );
  }
}
