import 'package:supabase_flutter/supabase_flutter.dart';

class UltronAuthService {
  SupabaseClient get client => Supabase.instance.client;

  Future<void> ensureAnonymousSession() async {
    if (client.auth.currentSession == null) {
      await client.auth.signInAnonymously();
    }
  }

  Future<String?> accessToken() async {
    return client.auth.currentSession?.accessToken;
  }
}
