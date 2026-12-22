import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../data/notifications_repository.dart';
import '../domain/rider_notification.dart';

enum NotificationsStatus { initial, loading, ready, error }

class NotificationsState {
  const NotificationsState({
    this.items = const <RiderNotification>[],
    this.unreadCount = 0,
    this.status = NotificationsStatus.initial,
    this.error,
  });

  final List<RiderNotification> items;
  final int unreadCount;
  final NotificationsStatus status;
  final String? error;

  NotificationsState copyWith({
    List<RiderNotification>? items,
    int? unreadCount,
    NotificationsStatus? status,
    String? error,
    bool clearError = false,
  }) {
    return NotificationsState(
      items: items ?? this.items,
      unreadCount: unreadCount ?? this.unreadCount,
      status: status ?? this.status,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class NotificationsController extends Notifier<NotificationsState> {
  NotificationsRepository get _repository => ref.read(notificationsRepositoryProvider);

  @override
  NotificationsState build() => const NotificationsState();

  /// Full load with visible loading/error states (history screen open).
  Future<void> load() async {
    if (state.status == NotificationsStatus.loading) return;
    state = state.copyWith(status: NotificationsStatus.loading, clearError: true);
    try {
      final NotificationFeed feed = await _repository.fetchAll();
      state = NotificationsState(
        items: feed.items,
        unreadCount: feed.unreadCount,
        status: NotificationsStatus.ready,
      );
    } on AppException catch (err) {
      state = state.copyWith(status: NotificationsStatus.error, error: err.message);
    } catch (_) {
      state = state.copyWith(
        status: NotificationsStatus.error,
        error: 'Could not load notifications. Please try again.',
      );
    }
  }

  /// Background refresh (push arrived, pull-to-refresh): keeps the last good
  /// list when the request fails.
  Future<void> refresh() async {
    try {
      final NotificationFeed feed = await _repository.fetchAll();
      state = NotificationsState(
        items: feed.items,
        unreadCount: feed.unreadCount,
        status: NotificationsStatus.ready,
      );
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  /// Seeds the bell badge from the dashboard summary before the list opens.
  void setUnreadCount(int count) {
    final int safe = count < 0 ? 0 : count;
    if (state.unreadCount == safe) return;
    state = state.copyWith(unreadCount: safe);
  }

  /// Optimistic read receipt; rolls back when the server rejects it.
  Future<void> markRead(String id) async {
    final int index = state.items.indexWhere((RiderNotification n) => n.id == id);
    if (index < 0 || state.items[index].isRead) return;
    final NotificationsState previous = state;
    final List<RiderNotification> updated = List<RiderNotification>.of(state.items)
      ..[index] = state.items[index].copyWith(isRead: true);
    state = state.copyWith(
      items: updated,
      unreadCount: state.unreadCount > 0 ? state.unreadCount - 1 : 0,
    );
    try {
      await _repository.markRead(id);
    } catch (_) {
      state = previous;
    }
  }

  Future<void> markAllRead() async {
    if (state.unreadCount == 0 && state.items.every((RiderNotification n) => n.isRead)) return;
    final NotificationsState previous = state;
    state = state.copyWith(
      items: <RiderNotification>[
        for (final RiderNotification n in state.items) n.isRead ? n : n.copyWith(isRead: true),
      ],
      unreadCount: 0,
    );
    try {
      await _repository.markAllRead();
    } catch (_) {
      state = previous;
    }
  }

  /// Swipe-to-delete; rolls back when the server rejects it.
  Future<void> delete(String id) async {
    final int index = state.items.indexWhere((RiderNotification n) => n.id == id);
    if (index < 0) return;
    final NotificationsState previous = state;
    final RiderNotification removed = state.items[index];
    final List<RiderNotification> updated = List<RiderNotification>.of(state.items)..removeAt(index);
    state = state.copyWith(
      items: updated,
      unreadCount: removed.isRead
          ? state.unreadCount
          : (state.unreadCount > 0 ? state.unreadCount - 1 : 0),
    );
    try {
      await _repository.deleteOne(id);
    } catch (_) {
      state = previous;
    }
  }
}

final notificationsControllerProvider =
    NotifierProvider<NotificationsController, NotificationsState>(NotificationsController.new);
