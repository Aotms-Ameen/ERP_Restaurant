import 'dart:async';

import 'package:flutter/services.dart' show HapticFeedback, SystemSound, SystemSoundType;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../auth/application/auth_controller.dart';
import '../../dashboard/application/dashboard_controller.dart';
import '../../orders/application/orders_controller.dart';
import '../data/notifications_repository.dart';
import '../data/push_service.dart';
import '../domain/notification_routing.dart';
import 'notification_preferences.dart';
import 'notifications_controller.dart';

/// Wires FCM into the app: registers this phone's token while signed in,
/// refreshes the dashboard and notification list on every push, alerts the
/// rider in the foreground and follows deep links when a push is tapped.
class PushCoordinator {
  PushCoordinator({
    required this.ref,
    required this.router,
    required this.messengerKey,
  });

  final WidgetRef ref;
  final GoRouter router;
  final GlobalKey<ScaffoldMessengerState> messengerKey;

  StreamSubscription<PushMessage>? _foregroundSub;
  StreamSubscription<PushMessage>? _openedSub;
  StreamSubscription<String>? _tokenSub;
  bool _started = false;
  int _generation = 0;

  bool get isStarted => _started;

  /// Called when a rider signs in / restores a session. Idempotent.
  Future<void> start() async {
    if (_started) return;
    _started = true;
    final int generation = ++_generation;

    await ref.read(notificationPreferencesProvider.notifier).load();
    if (!_isCurrent(generation)) return;

    final PushService push = ref.read(pushServiceProvider);

    _foregroundSub = push.foregroundMessages.listen(_onForegroundMessage);
    _openedSub = push.openedMessages.listen(_onOpenedMessage);
    _tokenSub = push.tokenRefreshes.listen(_registerToken);

    final String? token = await push.initialize();
    if (!_isCurrent(generation)) return;
    if (token != null && token.isNotEmpty) {
      await _registerToken(token);
    }
    if (!_isCurrent(generation)) return;

    final PushMessage? initial = await push.getInitialMessage();
    if (initial != null && _isCurrent(generation)) {
      _onOpenedMessage(initial);
    }
  }

  /// Called on sign-out: stops listening so a logged-out phone never reacts.
  void stop() {
    _generation++;
    _started = false;
    _foregroundSub?.cancel();
    _openedSub?.cancel();
    _tokenSub?.cancel();
    _foregroundSub = null;
    _openedSub = null;
    _tokenSub = null;
  }

  bool _isCurrent(int generation) => _started && generation == _generation;

  Future<void> _registerToken(String token) async {
    if (token.isEmpty || !ref.read(authControllerProvider).isAuthenticated) return;
    try {
      await ref.read(notificationsRepositoryProvider).registerDeviceToken(token: token);
    } catch (_) {
      // Registration is retried on the next token refresh / app start.
    }
  }

  void _onForegroundMessage(PushMessage message) {
    if (!ref.read(authControllerProvider).isAuthenticated) return;

    unawaited(ref.read(notificationsControllerProvider.notifier).refresh());
    unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
    unawaited(ref.read(ordersControllerProvider.notifier).refresh());

    final NotificationPreferences prefs = ref.read(notificationPreferencesProvider);
    if (prefs.sound) {
      unawaited(SystemSound.play(SystemSoundType.alert).catchError((Object _) {}));
    }
    if (prefs.vibration) {
      unawaited(HapticFeedback.mediumImpact().catchError((Object _) {}));
    }

    final ScaffoldMessengerState? messenger = messengerKey.currentState;
    if (messenger == null) return;

    final String? route = routeForNotification(
      type: message.type,
      event: message.event,
      deliveryId: message.deliveryId,
    );
    final String text = message.body.isEmpty
        ? message.title
        : (message.title.isEmpty ? message.body : '${message.title}\n${message.body}');

    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(text),
          duration: const Duration(seconds: 6),
          action: route == null
              ? null
              : SnackBarAction(
                  label: 'View',
                  onPressed: () => _navigate(route),
                ),
        ),
      );
  }

  void _onOpenedMessage(PushMessage message) {
    if (!ref.read(authControllerProvider).isAuthenticated) return;

    unawaited(ref.read(notificationsControllerProvider.notifier).refresh());
    unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
    unawaited(ref.read(ordersControllerProvider.notifier).refresh());
    _navigate(routeForNotification(
      type: message.type,
      event: message.event,
      deliveryId: message.deliveryId,
    ));
  }

  void _navigate(String? route) {
    if (route == null) return;
    router.go(route);
  }
}
