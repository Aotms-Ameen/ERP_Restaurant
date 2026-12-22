import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Secure persistence for the JWT issued by `POST /api/auth/login`.
///
/// The token is cached in memory so the Dio interceptor can attach the
/// Authorization header synchronously; the encrypted copy is only touched when
/// the app restores a session, signs in or signs out.
class TokenStore {
  TokenStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'biryanibox_rider_auth_token';

  final FlutterSecureStorage _storage;
  String? _token;
  bool _loaded = false;

  /// Synchronous view of the token for request interceptors.
  String? get token => _token;

  /// Reads the stored token once. Keystore failures are treated as "no
  /// session" instead of crashing the splash screen.
  Future<String?> load() async {
    if (_loaded) return _token;
    try {
      _token = await _storage.read(key: _key);
    } catch (_) {
      _token = null;
    }
    _loaded = true;
    return _token;
  }

  Future<void> save(String token) async {
    _token = token;
    _loaded = true;
    try {
      await _storage.write(key: _key, value: token);
    } catch (_) {
      // Keep the in-memory session even if the keystore refused the write.
    }
  }

  Future<void> clear() async {
    _token = null;
    _loaded = true;
    try {
      await _storage.delete(key: _key);
    } catch (_) {
      // Nothing else to do: the in-memory token is already gone.
    }
  }
}

final tokenStoreProvider = Provider<TokenStore>((Ref ref) => TokenStore());
