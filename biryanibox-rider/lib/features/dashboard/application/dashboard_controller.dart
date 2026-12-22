import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../notifications/application/notifications_controller.dart';
import '../data/dashboard_repository.dart';
import '../domain/dashboard_summary.dart';

enum DashboardStatus { initial, loading, ready, error }

class DashboardState {
  const DashboardState({
    this.status = DashboardStatus.initial,
    this.summary,
    this.error,
    this.isTogglingOnline = false,
  });

  final DashboardStatus status;
  final DashboardSummary? summary;
  final String? error;
  final bool isTogglingOnline;

  DashboardState copyWith({
    DashboardStatus? status,
    DashboardSummary? summary,
    String? error,
    bool clearError = false,
    bool? isTogglingOnline,
  }) {
    return DashboardState(
      status: status ?? this.status,
      summary: summary ?? this.summary,
      error: clearError ? null : (error ?? this.error),
      isTogglingOnline: isTogglingOnline ?? this.isTogglingOnline,
    );
  }
}

class DashboardController extends Notifier<DashboardState> {
  DashboardRepository get _repository => ref.read(dashboardRepositoryProvider);

  @override
  DashboardState build() => const DashboardState();

  /// Full load with visible loading/error states (Home tab opens, retry).
  Future<void> load() async {
    if (state.status == DashboardStatus.loading) return;
    state = state.copyWith(status: DashboardStatus.loading, clearError: true);
    try {
      final DashboardSummary summary = await _repository.fetchSummary();
      _apply(summary);
      state = DashboardState(status: DashboardStatus.ready, summary: summary);
    } on AppException catch (err) {
      _fail(err.message);
    } catch (_) {
      _fail('Could not load your dashboard. Please try again.');
    }
  }

  /// Silent refresh (pull-to-refresh, push received): keeps the last good
  /// snapshot when the request fails.
  Future<void> refresh() async {
    try {
      final DashboardSummary summary = await _repository.fetchSummary();
      _apply(summary);
      state = DashboardState(
        status: DashboardStatus.ready,
        summary: summary,
        isTogglingOnline: state.isTogglingOnline,
      );
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  /// Persists the online/offline switch. Rethrows [AppException] so the screen
  /// can surface the failure and keep the previous state.
  Future<void> setOnline(bool value) async {
    final DashboardSummary? summary = state.summary;
    if (summary == null || state.isTogglingOnline) return;
    state = state.copyWith(isTogglingOnline: true, clearError: true);
    try {
      final bool isOnline = await _repository.setAvailability(isOnline: value);
      final DashboardSummary base = state.summary ?? summary;
      state = state.copyWith(
        summary: base.copyWith(rider: base.rider.copyWith(isOnline: isOnline)),
        isTogglingOnline: false,
      );
    } on AppException {
      state = state.copyWith(isTogglingOnline: false);
      rethrow;
    } catch (_) {
      state = state.copyWith(isTogglingOnline: false);
      throw const AppException('Could not update your availability. Please try again.', code: 'server');
    }
  }

  void _apply(DashboardSummary summary) {
    ref.read(notificationsControllerProvider.notifier).setUnreadCount(summary.unreadNotifications);
  }

  void _fail(String message) {
    final bool hasSummary = state.summary != null;
    state = state.copyWith(
      status: hasSummary ? DashboardStatus.ready : DashboardStatus.error,
      error: message,
    );
  }
}

final dashboardControllerProvider =
    NotifierProvider<DashboardController, DashboardState>(DashboardController.new);
