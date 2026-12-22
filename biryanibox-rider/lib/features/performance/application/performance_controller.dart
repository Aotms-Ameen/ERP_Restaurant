import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../data/performance_repository.dart';
import '../domain/rider_performance.dart';

enum PerformanceStatus { initial, loading, ready, error }

class PerformanceState {
  const PerformanceState({
    this.status = PerformanceStatus.initial,
    this.performance,
    this.error,
  });

  final PerformanceStatus status;
  final RiderPerformance? performance;
  final String? error;

  PerformanceState copyWith({
    PerformanceStatus? status,
    RiderPerformance? performance,
    String? error,
    bool clearError = false,
  }) {
    return PerformanceState(
      status: status ?? this.status,
      performance: performance ?? this.performance,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class PerformanceController extends Notifier<PerformanceState> {
  PerformanceRepository get _repository => ref.read(performanceRepositoryProvider);

  @override
  PerformanceState build() => const PerformanceState();

  Future<void> load() async {
    if (state.status == PerformanceStatus.loading) return;
    state = state.copyWith(status: PerformanceStatus.loading, clearError: true);
    try {
      final RiderPerformance performance = await _repository.fetchPerformance();
      state = PerformanceState(status: PerformanceStatus.ready, performance: performance);
    } on AppException catch (err) {
      _fail(err.message);
    } catch (_) {
      _fail('Could not load your performance. Please try again.');
    }
  }

  /// Silent refresh (pull-to-refresh): keeps the last good snapshot on failure.
  Future<void> refresh() async {
    try {
      final RiderPerformance performance = await _repository.fetchPerformance();
      state = PerformanceState(status: PerformanceStatus.ready, performance: performance);
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  void _fail(String message) {
    final bool hasPerformance = state.performance != null;
    state = state.copyWith(
      status: hasPerformance ? PerformanceStatus.ready : PerformanceStatus.error,
      error: message,
    );
  }
}

final performanceControllerProvider =
    NotifierProvider<PerformanceController, PerformanceState>(PerformanceController.new);
