import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../data/shifts_repository.dart';
import '../domain/rider_shift.dart';

enum ShiftsStatus { initial, loading, ready, error }

class ShiftsState {
  const ShiftsState({
    this.status = ShiftsStatus.initial,
    this.summary,
    this.error,
    this.isMutating = false,
    this.actionError,
  });

  final ShiftsStatus status;
  final ShiftSummary? summary;
  final String? error;
  final bool isMutating;
  final String? actionError;

  ShiftsState copyWith({
    ShiftsStatus? status,
    ShiftSummary? summary,
    String? error,
    bool clearError = false,
    bool? isMutating,
    String? actionError,
    bool clearActionError = false,
  }) {
    return ShiftsState(
      status: status ?? this.status,
      summary: summary ?? this.summary,
      error: clearError ? null : (error ?? this.error),
      isMutating: isMutating ?? this.isMutating,
      actionError: clearActionError ? null : (actionError ?? this.actionError),
    );
  }
}

class ShiftsController extends Notifier<ShiftsState> {
  ShiftsRepository get _repository => ref.read(shiftsRepositoryProvider);

  @override
  ShiftsState build() => const ShiftsState();

  Future<void> load() async {
    if (state.status == ShiftsStatus.loading) return;
    state = state.copyWith(status: ShiftsStatus.loading, clearError: true, clearActionError: true);
    try {
      final ShiftSummary summary = await _repository.fetchSummary();
      state = ShiftsState(status: ShiftsStatus.ready, summary: summary);
    } on AppException catch (err) {
      _fail(err.message);
    } catch (_) {
      _fail('Could not load your shift. Please try again.');
    }
  }

  /// Silent refresh (pull-to-refresh): keeps the last good snapshot on failure.
  Future<void> refresh() async {
    try {
      final ShiftSummary summary = await _repository.fetchSummary();
      state = ShiftsState(status: ShiftsStatus.ready, summary: summary);
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  Future<void> startShift() => _mutate(_repository.startShift, 'Could not start your shift. Please try again.');

  Future<void> endShift() => _mutate(_repository.endShift, 'Could not end your shift. Please try again.');

  Future<void> startBreak() => _mutate(_repository.startBreak, 'Could not start your break. Please try again.');

  Future<void> endBreak() => _mutate(_repository.endBreak, 'Could not resume your shift. Please try again.');

  Future<void> _mutate(Future<void> Function() action, String fallback) async {
    if (state.isMutating) return;
    state = state.copyWith(isMutating: true, clearActionError: true);
    try {
      await action();
      final ShiftSummary summary = await _repository.fetchSummary();
      state = ShiftsState(status: ShiftsStatus.ready, summary: summary);
    } on AppException catch (err) {
      state = state.copyWith(isMutating: false, actionError: err.message);
    } catch (_) {
      state = state.copyWith(isMutating: false, actionError: fallback);
    }
  }

  void _fail(String message) {
    final bool hasSummary = state.summary != null;
    state = state.copyWith(
      status: hasSummary ? ShiftsStatus.ready : ShiftsStatus.error,
      error: message,
      isMutating: false,
    );
  }
}

final shiftsControllerProvider =
    NotifierProvider<ShiftsController, ShiftsState>(ShiftsController.new);
