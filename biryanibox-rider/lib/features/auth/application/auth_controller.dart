import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/token_store.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../notifications/data/push_service.dart';
import '../data/auth_repository.dart';
import '../domain/rider_user.dart';

enum AuthStatus { unknown, authenticated, unauthenticated }

class AuthState {
  const AuthState({
    this.status = AuthStatus.unknown,
    this.user,
    this.isSubmitting = false,
    this.error,
    this.errorCode,
  });

  final AuthStatus status;
  final RiderUser? user;
  final bool isSubmitting;
  final String? error;
  final String? errorCode;

  bool get isAuthenticated => status == AuthStatus.authenticated;

  AuthState copyWith({
    AuthStatus? status,
    RiderUser? user,
    bool clearUser = false,
    bool? isSubmitting,
    String? error,
    bool clearError = false,
    String? errorCode,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: clearUser ? null : (user ?? this.user),
      isSubmitting: isSubmitting ?? this.isSubmitting,
      error: clearError ? null : (error ?? this.error),
      errorCode: clearError ? null : (errorCode ?? this.errorCode),
    );
  }
}

class AuthController extends Notifier<AuthState> {
  AuthRepository get _repository => ref.read(authRepositoryProvider);
  TokenStore get _tokens => ref.read(tokenStoreProvider);

  @override
  AuthState build() => const AuthState();

  /// Called by the splash screen. Returns true when the stored token belongs to
  /// an approved rider. A rejected token is cleared; a network failure is
  /// rethrown as [AppException] (`code: 'network'`) so the splash can retry.
  Future<bool> restoreSession() async {
    final String? token = await _tokens.load();
    if (token == null || token.isEmpty) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return false;
    }

    try {
      final RiderUser user = await _repository.fetchMe();
      state = AuthState(status: AuthStatus.authenticated, user: user);
      return true;
    } on AppException catch (err) {
      if (err.code == 'unauthorized' || err.code == 'forbidden') {
        await _tokens.clear();
        state = const AuthState(status: AuthStatus.unauthenticated);
        return false;
      }
      rethrow;
    }
  }

  Future<bool> login({required String email, required String password}) async {
    state = state.copyWith(isSubmitting: true, clearError: true);
    try {
      final RiderUser user = await _repository.login(email: email, password: password);
      state = AuthState(status: AuthStatus.authenticated, user: user);
      return true;
    } on AppException catch (err) {
      state = AuthState(
        status: AuthStatus.unauthenticated,
        error: err.message,
        errorCode: err.code,
      );
      return false;
    } catch (_) {
      state = const AuthState(
        status: AuthStatus.unauthenticated,
        error: 'Something went wrong. Please try again.',
        errorCode: 'server',
      );
      return false;
    }
  }

  Future<void> logout() async {
    // Detach this phone from the rider before the JWT is cleared so pushes
    // stop reaching a signed-out device.
    final String? pushToken = ref.read(pushServiceProvider).currentToken;
    if (pushToken != null && pushToken.isNotEmpty) {
      try {
        await ref.read(notificationsRepositoryProvider).unregisterDeviceToken(pushToken);
      } catch (_) {
        // Best effort: sign-out must not be blocked by push cleanup.
      }
    }
    await _repository.logout();
    await _tokens.clear();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  void clearError() {
    if (state.error != null) {
      state = state.copyWith(clearError: true);
    }
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);
