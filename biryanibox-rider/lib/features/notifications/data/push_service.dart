import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform, kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A push reduced to what the rider UI cares about. `type` / `event` /
/// `orderId` / `deliveryId` come from the FCM `data` block the backend sends.
class PushMessage {
  const PushMessage({
    required this.title,
    required this.body,
    this.type,
    this.event,
    this.orderId,
    this.deliveryId,
  });

  final String title;
  final String body;
  final String? type;
  final String? event;
  final String? orderId;
  final String? deliveryId;

  factory PushMessage.fromRemoteMessage(RemoteMessage message) {
    final Map<String, dynamic> data = message.data;
    String? read(String key) {
      final Object? value = data[key];
      if (value == null) return null;
      final String text = value.toString().trim();
      return text.isEmpty ? null : text;
    }

    return PushMessage(
      title: message.notification?.title ?? read('title') ?? 'BiryaniBox Rider',
      body: message.notification?.body ?? read('body') ?? '',
      type: read('type'),
      event: read('event'),
      orderId: read('order_id'),
      deliveryId: read('delivery_id'),
    );
  }
}

/// FCM boundary so the app and widget tests never touch Firebase directly.
abstract class PushService {
  String? get currentToken;
  Stream<PushMessage> get foregroundMessages;
  Stream<PushMessage> get openedMessages;
  Stream<String> get tokenRefreshes;

  /// Requests permission and starts listening. Returns the FCM token, or null
  /// when push is unavailable on this device/build.
  Future<String?> initialize();

  /// The push that launched the app from a terminated state, if any.
  Future<PushMessage?> getInitialMessage();

  Future<void> dispose();
}

/// Runs in its own isolate when a push arrives while the app is terminated or
/// backgrounded. The OS draws the notification; this hook just keeps Firebase
/// initialised for data-only payloads.
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (_) {
    // Missing google-services config: nothing to do in the background isolate.
  }
}

class FirebasePushService implements PushService {
  final StreamController<PushMessage> _foreground = StreamController<PushMessage>.broadcast();
  final StreamController<PushMessage> _opened = StreamController<PushMessage>.broadcast();
  final StreamController<String> _tokenRefreshes = StreamController<String>.broadcast();

  final List<StreamSubscription<dynamic>> _subscriptions = <StreamSubscription<dynamic>>[];
  String? _token;
  bool _initialized = false;
  bool _available = false;

  @override
  String? get currentToken => _token;

  @override
  Stream<PushMessage> get foregroundMessages => _foreground.stream;

  @override
  Stream<PushMessage> get openedMessages => _opened.stream;

  @override
  Stream<String> get tokenRefreshes => _tokenRefreshes.stream;

  @override
  Future<String?> initialize() async {
    if (_initialized) return _token;
    _initialized = true;

    final bool mobile = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
    if (!mobile) return null;

    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp();
      }
      final FirebaseMessaging messaging = FirebaseMessaging.instance;
      await messaging.requestPermission(alert: true, badge: true, sound: true);
      // Foreground pushes are surfaced in-app (SnackBar + sound/vibration
      // preference), so the OS should not draw a second banner for them.
      await messaging.setForegroundNotificationPresentationOptions(
        alert: false,
        badge: true,
        sound: false,
      );

      _subscriptions.add(FirebaseMessaging.onMessage.listen((RemoteMessage message) {
        _foreground.add(PushMessage.fromRemoteMessage(message));
      }));
      _subscriptions.add(FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
        _opened.add(PushMessage.fromRemoteMessage(message));
      }));
      // The backend stores FCM registration tokens, not Firebase Installation
      // IDs, so the token API stays in use until the push relay migrates to
      // `register()` / `onRegistered`.
      // ignore: deprecated_member_use
      _subscriptions.add(messaging.onTokenRefresh.listen((String token) {
        _token = token;
        _tokenRefreshes.add(token);
      }));

      // ignore: deprecated_member_use
      _token = await messaging.getToken();
      _available = true;
      return _token;
    } catch (_) {
      // No google-services.json / Play services missing: run without push.
      _available = false;
      return null;
    }
  }

  @override
  Future<PushMessage?> getInitialMessage() async {
    if (!_available) return null;
    try {
      final RemoteMessage? message = await FirebaseMessaging.instance.getInitialMessage();
      return message == null ? null : PushMessage.fromRemoteMessage(message);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> dispose() async {
    for (final StreamSubscription<dynamic> subscription in _subscriptions) {
      await subscription.cancel();
    }
    _subscriptions.clear();
    await _foreground.close();
    await _opened.close();
    await _tokenRefreshes.close();
  }
}

final pushServiceProvider = Provider<PushService>((Ref ref) {
  final PushService service = FirebasePushService();
  ref.onDispose(() {
    service.dispose();
  });
  return service;
});
