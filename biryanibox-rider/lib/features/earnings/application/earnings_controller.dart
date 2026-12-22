import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../data/earnings_repository.dart';
import '../domain/rider_earnings.dart';

enum EarningsStatus { initial, loading, ready, error }

class EarningsState {
  const EarningsState({
    this.status = EarningsStatus.initial,
    this.summary,
    this.error,
    this.reconciliation,
    this.isSubmittingHandover = false,
    this.handoverError,
  });

  final EarningsStatus status;
  final EarningsSummary? summary;
  final String? error;
  final ReconciliationSummary? reconciliation;
  final bool isSubmittingHandover;
  final String? handoverError;

  EarningsState copyWith({
    EarningsStatus? status,
    EarningsSummary? summary,
    String? error,
    bool clearError = false,
    ReconciliationSummary? reconciliation,
    bool? isSubmittingHandover,
    String? handoverError,
    bool clearHandoverError = false,
  }) {
    return EarningsState(
      status: status ?? this.status,
      summary: summary ?? this.summary,
      error: clearError ? null : (error ?? this.error),
      reconciliation: reconciliation ?? this.reconciliation,
      isSubmittingHandover: isSubmittingHandover ?? this.isSubmittingHandover,
      handoverError: clearHandoverError ? null : (handoverError ?? this.handoverError),
    );
  }
}

class EarningsController extends Notifier<EarningsState> {
  EarningsRepository get _repository => ref.read(earningsRepositoryProvider);

  @override
  EarningsState build() => const EarningsState();

  /// Full load with visible loading/error states (Earnings tab opens, retry).
  Future<void> load() async {
    if (state.status == EarningsStatus.loading) return;
    state = state.copyWith(status: EarningsStatus.loading, clearError: true, clearHandoverError: true);
    try {
      final EarningsSummary summary = await _repository.fetchEarnings();
      final ReconciliationSummary? reconciliation = await _fetchReconciliation();
      state = EarningsState(
        status: EarningsStatus.ready,
        summary: summary,
        reconciliation: reconciliation ?? state.reconciliation,
      );
    } on AppException catch (err) {
      _fail(err.message);
    } catch (_) {
      _fail('Could not load your earnings. Please try again.');
    }
  }

  /// Silent refresh (pull-to-refresh): keeps the last good snapshot on failure.
  Future<void> refresh() async {
    try {
      final EarningsSummary summary = await _repository.fetchEarnings();
      final ReconciliationSummary? reconciliation = await _fetchReconciliation();
      state = EarningsState(
        status: EarningsStatus.ready,
        summary: summary,
        reconciliation: reconciliation ?? state.reconciliation,
      );
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  /// Submits the pending COD cash handover and refreshes earnings +
  /// reconciliation. Returns true when the handover was accepted.
  Future<bool> submitHandover({required num submittedAmount, String? notes}) async {
    if (state.isSubmittingHandover) return false;
    state = state.copyWith(isSubmittingHandover: true, clearHandoverError: true);
    try {
      await _repository.submitHandover(submittedAmount: submittedAmount, notes: notes);
      EarningsSummary? summary;
      try {
        summary = await _repository.fetchEarnings();
      } catch (_) {
        summary = state.summary;
      }
      final ReconciliationSummary? reconciliation = await _fetchReconciliation();
      state = EarningsState(
        status: EarningsStatus.ready,
        summary: summary ?? state.summary,
        reconciliation: reconciliation ?? state.reconciliation,
      );
      return true;
    } on AppException catch (err) {
      state = state.copyWith(isSubmittingHandover: false, handoverError: err.message);
      return false;
    } catch (_) {
      state = state.copyWith(
        isSubmittingHandover: false,
        handoverError: 'Could not submit your cash handover. Please try again.',
      );
      return false;
    }
  }

  void clearHandoverError() {
    if (state.handoverError == null) return;
    state = state.copyWith(clearHandoverError: true);
  }

  /// Reconciliation is additive: a failure keeps the last snapshot and never
  /// blocks the earnings dashboard itself.
  Future<ReconciliationSummary?> _fetchReconciliation() async {
    try {
      return await _repository.fetchReconciliation();
    } catch (_) {
      return null;
    }
  }

  void _fail(String message) {
    final bool hasSummary = state.summary != null;
    state = state.copyWith(
      status: hasSummary ? EarningsStatus.ready : EarningsStatus.error,
      error: message,
    );
  }
}

final earningsControllerProvider =
    NotifierProvider<EarningsController, EarningsState>(EarningsController.new);
