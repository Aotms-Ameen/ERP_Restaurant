import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Rider-controlled alert behaviour for foreground pushes.
class NotificationPreferences {
  const NotificationPreferences({this.sound = true, this.vibration = true});

  final bool sound;
  final bool vibration;

  NotificationPreferences copyWith({bool? sound, bool? vibration}) {
    return NotificationPreferences(
      sound: sound ?? this.sound,
      vibration: vibration ?? this.vibration,
    );
  }
}

class NotificationPreferencesController extends Notifier<NotificationPreferences> {
  static const String soundKey = 'rider_notification_sound';
  static const String vibrationKey = 'rider_notification_vibration';

  bool _loaded = false;

  @override
  NotificationPreferences build() => const NotificationPreferences();

  /// Reads the stored toggles once. Defaults (both on) apply until then.
  Future<void> load() async {
    if (_loaded) return;
    _loaded = true;
    try {
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      state = NotificationPreferences(
        sound: prefs.getBool(soundKey) ?? true,
        vibration: prefs.getBool(vibrationKey) ?? true,
      );
    } catch (_) {
      // Storage unavailable: keep the defaults.
    }
  }

  Future<void> setSound(bool value) async {
    state = state.copyWith(sound: value);
    await _persist(soundKey, value);
  }

  Future<void> setVibration(bool value) async {
    state = state.copyWith(vibration: value);
    await _persist(vibrationKey, value);
  }

  Future<void> _persist(String key, bool value) async {
    try {
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      await prefs.setBool(key, value);
    } catch (_) {
      // The in-memory toggle still applies for this session.
    }
  }
}

final notificationPreferencesProvider =
    NotifierProvider<NotificationPreferencesController, NotificationPreferences>(
  NotificationPreferencesController.new,
);
