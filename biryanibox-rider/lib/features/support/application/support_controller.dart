import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../data/support_repository.dart';
import '../domain/support_models.dart';

enum SupportStatus { initial, loading, ready, error }

class SupportState {
  const SupportState({
    this.status = SupportStatus.initial,
    this.overview,
    this.error,
    this.isSubmittingTicket = false,
    this.isSendingSos = false,
  });

  final SupportStatus status;
  final SupportOverview? overview;
  final String? error;
  final bool isSubmittingTicket;
  final bool isSendingSos;

  SupportState copyWith({
    SupportStatus? status,
    SupportOverview? overview,
    String? error,
    bool clearError = false,
    bool? isSubmittingTicket,
    bool? isSendingSos,
  }) {
    return SupportState(
      status: status ?? this.status,
      overview: overview ?? this.overview,
      error: clearError ? null : (error ?? this.error),
      isSubmittingTicket: isSubmittingTicket ?? this.isSubmittingTicket,
      isSendingSos: isSendingSos ?? this.isSendingSos,
    );
  }
}

class SupportController extends Notifier<SupportState> {
  SupportRepository get _repository => ref.read(supportRepositoryProvider);

  @override
  SupportState build() => const SupportState();

  /// Full load with visible loading/error states (screen open, retry).
  Future<void> load() async {
    if (state.status == SupportStatus.loading) return;
    state = state.copyWith(status: SupportStatus.loading, clearError: true);
    try {
      final SupportOverview overview = await _repository.fetchOverview();
      state = SupportState(status: SupportStatus.ready, overview: overview);
    } on AppException catch (err) {
      _fail(err.message);
    } catch (_) {
      _fail('Could not load support details. Please try again.');
    }
  }

  /// Silent refresh (pull-to-refresh): keeps the last good snapshot on failure.
  Future<void> refresh() async {
    try {
      final SupportOverview overview = await _repository.fetchOverview();
      state = SupportState(
        status: SupportStatus.ready,
        overview: overview,
        isSubmittingTicket: state.isSubmittingTicket,
        isSendingSos: state.isSendingSos,
      );
    } catch (_) {
      // Keep whatever is already on screen.
    }
  }

  /// Opens a ticket and prepends it to the history. Rethrows [AppException]
  /// so the sheet can keep the rider's draft and show the failure.
  Future<SupportTicket> submitTicket({
    required SupportCategory category,
    required String subject,
    required String description,
    String? deliveryId,
  }) async {
    if (state.isSubmittingTicket) {
      throw const AppException('Please wait, your ticket is being submitted.', code: 'conflict');
    }
    state = state.copyWith(isSubmittingTicket: true, clearError: true);
    try {
      final SupportTicket created = await _repository.createTicket(
        category: category.code,
        subject: subject,
        description: description,
        deliveryId: deliveryId,
      );
      final SupportOverview? overview = state.overview;
      state = state.copyWith(
        isSubmittingTicket: false,
        overview: overview?.copyWith(
          tickets: <SupportTicket>[created, ...overview.tickets],
          openTickets: overview.openTickets + 1,
        ),
      );
      return created;
    } on AppException {
      state = state.copyWith(isSubmittingTicket: false);
      rethrow;
    } catch (_) {
      state = state.copyWith(isSubmittingTicket: false);
      throw const AppException('Could not submit your ticket. Please try again.', code: 'server');
    }
  }

  /// Raises an emergency SOS; on success the returned alert becomes the
  /// active alert shown on screen. Rethrows [AppException] on failure.
  Future<SosResult> sendSos({
    double? lat,
    double? lng,
    String? address,
    String? message,
    String? deliveryId,
  }) async {
    if (state.isSendingSos) {
      throw const AppException('An SOS alert is already being sent.', code: 'conflict');
    }
    state = state.copyWith(isSendingSos: true, clearError: true);
    try {
      final SosResult result = await _repository.triggerSos(
        lat: lat,
        lng: lng,
        address: address,
        message: message,
        deliveryId: deliveryId,
      );
      final SupportOverview? overview = state.overview;
      final SosAlert? active = result.alert.isActive ? result.alert : null;
      state = state.copyWith(
        isSendingSos: false,
        overview: overview?.copyWith(activeSos: active),
      );
      return result;
    } on AppException {
      state = state.copyWith(isSendingSos: false);
      rethrow;
    } catch (_) {
      state = state.copyWith(isSendingSos: false);
      throw const AppException('Could not send the SOS alert. Please try again.', code: 'server');
    }
  }

  void _fail(String message) {
    final bool hasOverview = state.overview != null;
    state = state.copyWith(
      status: hasOverview ? SupportStatus.ready : SupportStatus.error,
      error: message,
    );
  }
}

final supportControllerProvider =
    NotifierProvider<SupportController, SupportState>(SupportController.new);
