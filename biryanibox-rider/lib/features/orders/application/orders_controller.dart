import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../dashboard/application/dashboard_controller.dart';
import '../data/orders_repository.dart';
import '../domain/rider_delivery.dart';

enum OrdersStatus { initial, loading, ready, error }

class OrdersState {
  const OrdersState({
    this.status = OrdersStatus.initial,
    this.available = const <RiderDelivery>[],
    this.active,
    this.history = const <RiderDelivery>[],
    this.skipped = const <RiderDelivery>[],
    this.error,
    this.busyIds = const <String>{},
    this.restaurant = const RestaurantInfo(),
    this.serverTime,
  });

  final OrdersStatus status;
  final List<RiderDelivery> available;
  final RiderDelivery? active;
  final List<RiderDelivery> history;
  final List<RiderDelivery> skipped;
  final String? error;

  /// Request ids with an accept/skip call in flight.
  final Set<String> busyIds;
  final RestaurantInfo restaurant;
  final DateTime? serverTime;

  bool isBusy(String id) => busyIds.contains(id);

  OrdersState copyWith({
    OrdersStatus? status,
    List<RiderDelivery>? available,
    RiderDelivery? active,
    bool clearActive = false,
    List<RiderDelivery>? history,
    List<RiderDelivery>? skipped,
    String? error,
    bool clearError = false,
    Set<String>? busyIds,
    RestaurantInfo? restaurant,
    DateTime? serverTime,
  }) {
    return OrdersState(
      status: status ?? this.status,
      available: available ?? this.available,
      active: clearActive ? null : (active ?? this.active),
      history: history ?? this.history,
      skipped: skipped ?? this.skipped,
      error: clearError ? null : (error ?? this.error),
      busyIds: busyIds ?? this.busyIds,
      restaurant: restaurant ?? this.restaurant,
      serverTime: serverTime ?? this.serverTime,
    );
  }
}

class OrdersController extends Notifier<OrdersState> {
  OrdersRepository get _repository => ref.read(ordersRepositoryProvider);

  @override
  OrdersState build() => const OrdersState();

  /// Full load with visible loading/error states (Orders tab opens, retry).
  Future<void> load() async {
    if (state.status == OrdersStatus.loading) return;
    state = state.copyWith(status: OrdersStatus.loading, clearError: true);
    final _OrdersSnapshot snapshot = await _fetchAll();
    if (!snapshot.anyOk) {
      state = state.copyWith(
        status: OrdersStatus.error,
        error: 'Could not load delivery requests. Please try again.',
      );
      return;
    }
    state = OrdersState(
      status: OrdersStatus.ready,
      available: snapshot.feed?.items ?? const <RiderDelivery>[],
      active: snapshot.activeOk ? snapshot.active : state.active,
      history: snapshot.historyOk ? (snapshot.history ?? const <RiderDelivery>[]) : state.history,
      skipped: snapshot.skippedOk ? (snapshot.skipped ?? const <RiderDelivery>[]) : state.skipped,
      busyIds: state.busyIds,
      restaurant: snapshot.feed?.restaurant ?? state.restaurant,
      serverTime: snapshot.feed?.serverTime ?? state.serverTime,
    );
  }

  /// Silent refresh (pull-to-refresh, push received, 15 s poll): keeps the
  /// last good lists when an endpoint fails.
  Future<void> refresh() async {
    if (state.status == OrdersStatus.loading) return;
    final _OrdersSnapshot snapshot = await _fetchAll();
    if (!snapshot.anyOk) return;
    state = state.copyWith(
      status: OrdersStatus.ready,
      clearError: true,
      available: snapshot.feed != null ? snapshot.feed!.items : state.available,
      active: snapshot.activeOk ? snapshot.active : null,
      clearActive: snapshot.activeOk && snapshot.active == null,
      history: snapshot.historyOk ? (snapshot.history ?? const <RiderDelivery>[]) : state.history,
      skipped: snapshot.skippedOk ? (snapshot.skipped ?? const <RiderDelivery>[]) : state.skipped,
      restaurant: snapshot.feed?.restaurant ?? state.restaurant,
      serverTime: snapshot.feed?.serverTime ?? state.serverTime,
    );
  }

  /// One-second countdown tick: decrements the server-provided expiry on every
  /// open request and drops cards whose window has closed.
  void tick() {
    if (state.available.isEmpty) return;
    bool changed = false;
    final List<RiderDelivery> updated = <RiderDelivery>[];
    for (final RiderDelivery delivery in state.available) {
      final int? remaining = delivery.secondsToExpiry;
      if (remaining == null) {
        updated.add(delivery);
        continue;
      }
      changed = true;
      final int next = remaining - 1;
      if (next > 0) {
        updated.add(delivery.copyWith(secondsToExpiry: next));
      }
      // next <= 0: the request window closed. The server stamps `expired_at`
      // on the next fetch, so the card is simply dropped here.
    }
    if (!changed) return;
    state = state.copyWith(available: updated);
  }

  /// Claims a request. Throws [AppException] so the screen can surface the
  /// server message (already accepted by another rider / request expired).
  Future<RiderDelivery> accept(String id) async {
    if (state.busyIds.contains(id)) {
      throw const AppException('This request is already being processed.', code: 'conflict');
    }
    _setBusy(id, true);
    try {
      final RiderDelivery accepted = await _repository.accept(id);
      state = state.copyWith(
        available: state.available.where((RiderDelivery d) => d.id != id).toList(),
        active: accepted,
        status: OrdersStatus.ready,
      );
      unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
      return accepted;
    } on AppException catch (err) {
      // 409 (another rider won the race) or 400 (request expired / no longer
      // open): the request is gone from this rider's Available list.
      if (err.code == 'conflict' || err.code == 'validation') {
        state = state.copyWith(
          available: state.available.where((RiderDelivery d) => d.id != id).toList(),
        );
        unawaited(refresh());
      }
      rethrow;
    } finally {
      _setBusy(id, false);
    }
  }

  /// Replaces the cached active delivery after a pickup-step response
  /// (reached restaurant, OTP verified, pickup confirmed) so the Orders tab
  /// reflects the new state without waiting for the next poll.
  void applyActive(RiderDelivery updated) {
    if (state.active != null && state.active!.id != updated.id) return;
    state = state.copyWith(active: updated, status: OrdersStatus.ready);
    unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
  }

  /// Clears the cached active trip once it is finished (paid / failed) and
  /// refreshes orders + dashboard so the Orders tab no longer offers it.
  void clearActive() {
    state = state.copyWith(clearActive: true, status: OrdersStatus.ready);
    unawaited(refresh());
    unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
  }

  /// Rejects a request with an optional reason; managers are notified by the
  /// backend and the request moves to the rider's Skipped tab.
  Future<void> skip(String id, {String? reason}) async {
    if (state.busyIds.contains(id)) return;
    final String? cleaned = reason?.trim();
    _setBusy(id, true);
    try {
      final RiderDelivery skipped = await _repository.skip(id, reason: cleaned);
      final String? finalReason =
          (cleaned == null || cleaned.isEmpty) ? skipped.skipReason : cleaned;
      final RiderDelivery entry = skipped.copyWith(
        skipReason: finalReason,
        skippedAt: skipped.skippedAt ?? DateTime.now(),
      );
      state = state.copyWith(
        available: state.available.where((RiderDelivery d) => d.id != id).toList(),
        skipped: <RiderDelivery>[
          entry,
          ...state.skipped.where((RiderDelivery d) => d.id != id),
        ],
      );
      unawaited(refresh());
      unawaited(ref.read(dashboardControllerProvider.notifier).refresh());
    } finally {
      _setBusy(id, false);
    }
  }

  void _setBusy(String id, bool busy) {
    final Set<String> next = Set<String>.of(state.busyIds);
    if (busy) {
      next.add(id);
    } else {
      next.remove(id);
    }
    state = state.copyWith(busyIds: next);
  }

  Future<_OrdersSnapshot> _fetchAll() async {
    final Future<({AvailableFeed? value, bool ok})> feedFuture =
        _attempt<AvailableFeed>(() => _repository.fetchAvailable());
    final Future<({RiderDelivery? value, bool ok})> activeFuture =
        _attempt<RiderDelivery?>(() => _repository.fetchActive());
    final Future<({List<RiderDelivery>? value, bool ok})> historyFuture =
        _attempt<List<RiderDelivery>>(() => _repository.fetchCompleted());
    final Future<({List<RiderDelivery>? value, bool ok})> skippedFuture =
        _attempt<List<RiderDelivery>>(() => _repository.fetchSkipped());
    final ({AvailableFeed? value, bool ok}) feed = await feedFuture;
    final ({RiderDelivery? value, bool ok}) active = await activeFuture;
    final ({List<RiderDelivery>? value, bool ok}) history = await historyFuture;
    final ({List<RiderDelivery>? value, bool ok}) skipped = await skippedFuture;
    return _OrdersSnapshot(
      feed: feed.ok ? feed.value : null,
      active: active.value,
      activeOk: active.ok,
      history: history.value,
      historyOk: history.ok,
      skipped: skipped.value,
      skippedOk: skipped.ok,
    );
  }

  Future<({T? value, bool ok})> _attempt<T>(Future<T> Function() action) async {
    try {
      return (value: await action(), ok: true);
    } on AppException {
      return (value: null, ok: false);
    } catch (_) {
      return (value: null, ok: false);
    }
  }
}

class _OrdersSnapshot {
  const _OrdersSnapshot({
    this.feed,
    this.active,
    this.activeOk = false,
    this.history,
    this.historyOk = false,
    this.skipped,
    this.skippedOk = false,
  });

  final AvailableFeed? feed;
  final RiderDelivery? active;
  final bool activeOk;
  final List<RiderDelivery>? history;
  final bool historyOk;
  final List<RiderDelivery>? skipped;
  final bool skippedOk;

  bool get anyOk => feed != null || activeOk || historyOk || skippedOk;
}

final ordersControllerProvider =
    NotifierProvider<OrdersController, OrdersState>(OrdersController.new);
