import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/proof_photo_picker.dart';
import '../../../core/services/rider_launcher.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/state_views.dart';
import '../../orders/application/orders_controller.dart';
import '../../orders/data/orders_repository.dart';
import '../../orders/domain/rider_delivery.dart';
import '../domain/delivery_failure_reason.dart';
import 'widgets/delivery_failure_sheet.dart';

/// Delivery management (master prompt §8): customer details with navigation
/// and call, "reached customer", customer delivery OTP verification (sent on
/// WhatsApp), optional proof-of-delivery photo, confirm delivery, collect
/// payment, and failed-delivery / return-to-restaurant reporting.
///
/// The plain delivery OTP is never stored or shown by this screen — the
/// customer receives it and the rider types it in. Delivery cannot be
/// confirmed until the OTP is verified.
class DeliveryScreen extends ConsumerStatefulWidget {
  const DeliveryScreen({super.key, this.deliveryId});

  final String? deliveryId;

  @override
  ConsumerState<DeliveryScreen> createState() => _DeliveryScreenState();
}

class _DeliveryScreenState extends ConsumerState<DeliveryScreen> {
  final TextEditingController _otp = TextEditingController();

  bool _reachedBusy = false;
  bool _verifyBusy = false;
  bool _resendBusy = false;
  bool _proofBusy = false;
  bool _confirmBusy = false;
  bool _paidBusy = false;
  bool _failBusy = false;
  bool _returnBusy = false;
  String? _otpError;
  String? _proofUrl;
  String? _proofName;

  /// Once a delivery fails it drops out of `/my-active`; keep the last updated
  /// row locally so the screen can show the failure and return actions.
  RiderDelivery? _finished;

  OrdersRepository get _repository => ref.read(ordersRepositoryProvider);

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      final OrdersState current = ref.read(ordersControllerProvider);
      final OrdersController controller = ref.read(ordersControllerProvider.notifier);
      if (current.status == OrdersStatus.initial) {
        controller.load();
      } else {
        controller.refresh();
      }
    });
  }

  @override
  void dispose() {
    _otp.dispose();
    super.dispose();
  }

  void _snack(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _markReached(RiderDelivery delivery) async {
    if (_reachedBusy) return;
    setState(() => _reachedBusy = true);
    try {
      final RiderDelivery updated = await _repository.reachedCustomer(delivery.id);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      _snack('Customer arrival recorded. Ask the customer for the delivery OTP sent on WhatsApp.');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not record your arrival. Please try again.');
    } finally {
      if (mounted) setState(() => _reachedBusy = false);
    }
  }

  Future<void> _verifyOtp(RiderDelivery delivery) async {
    if (_verifyBusy) return;
    final String code = _otp.text.trim();
    if (code.length != 4) {
      setState(() => _otpError = 'Enter the 4-digit delivery OTP shared by the customer.');
      return;
    }
    setState(() {
      _verifyBusy = true;
      _otpError = null;
    });
    try {
      RiderDelivery updated = await _repository.verifyDeliveryOtp(delivery.id, code);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      // Correct customer OTP completes the whole delivery: confirm delivery,
      // then close the trip as paid so the order is fully completed.
      updated = await _repository.confirmDelivery(
        delivery.id,
        otp: code,
        proofUrl: _proofUrl ?? delivery.proofOfDeliveryUrl,
      );
      if (!mounted) return;
      setState(() => _finished = updated);
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      try {
        await _repository.markPaid(delivery.id);
        if (!mounted) return;
        ref.read(ordersControllerProvider.notifier).clearActive();
        _snack('Delivery OTP verified — delivery completed!');
        context.go('${AppRoutes.orders}?tab=history');
        return;
      } catch (_) {
        if (!mounted) return;
        _snack('Delivery OTP verified — delivery confirmed. Collect payment to close the trip.');
        return;
      }
    } on AppException catch (err) {
      if (mounted) setState(() => _otpError = err.message);
    } catch (_) {
      if (mounted) setState(() => _otpError = 'Could not verify the delivery OTP. Please try again.');
    } finally {
      if (mounted) setState(() => _verifyBusy = false);
    }
  }

  Future<void> _resendOtp(RiderDelivery delivery) async {
    if (_resendBusy) return;
    setState(() => _resendBusy = true);
    try {
      final String message = await _repository.resendDeliveryOtp(delivery.id);
      _snack(message);
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not resend the delivery OTP. Please try again.');
    } finally {
      if (mounted) setState(() => _resendBusy = false);
    }
  }

  Future<void> _addProof(RiderDelivery delivery) async {
    if (_proofBusy) return;
    PickedProofPhoto? photo;
    try {
      photo = await ref.read(proofPhotoPickerProvider).pickPhoto();
    } catch (_) {
      _snack('Could not open the camera. Check camera permission and try again.');
      return;
    }
    if (photo == null || !mounted) return;
    setState(() => _proofBusy = true);
    try {
      final String url = await _repository.uploadProofOfDelivery(
        delivery.id,
        filePath: photo.path,
        filename: photo.filename,
      );
      if (!mounted) return;
      setState(() {
        _proofUrl = url;
        _proofName = photo!.filename;
      });
      _snack('Proof of delivery photo added.');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not upload the proof photo. Please try again.');
    } finally {
      if (mounted) setState(() => _proofBusy = false);
    }
  }

  Future<void> _confirmDelivery(RiderDelivery delivery) async {
    if (_confirmBusy) return;
    setState(() => _confirmBusy = true);
    try {
      final RiderDelivery updated = await _repository.confirmDelivery(
        delivery.id,
        otp: _otp.text.trim(),
        proofUrl: _proofUrl ?? delivery.proofOfDeliveryUrl,
      );
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      _snack('Delivery confirmed. Order marked as delivered.');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not confirm the delivery. Please try again.');
    } finally {
      if (mounted) setState(() => _confirmBusy = false);
    }
  }

  Future<void> _markPaid(RiderDelivery delivery) async {
    if (_paidBusy) return;
    setState(() => _paidBusy = true);
    try {
      await _repository.markPaid(delivery.id);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).clearActive();
      _snack('Payment collected. Order complete — great job!');
      context.go('${AppRoutes.orders}?tab=history');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not complete the delivery. Please try again.');
    } finally {
      if (mounted) setState(() => _paidBusy = false);
    }
  }

  Future<void> _reportFailure(RiderDelivery delivery) async {
    if (_failBusy) return;
    final bool needsReturn = delivery.isOutForDelivery || delivery.pickedUpAt != null;
    final DeliveryFailureReport? report = await showDeliveryFailureSheet(
      context,
      orderNumber: delivery.orderNumber,
      needsReturn: needsReturn,
    );
    if (report == null || !mounted) return;
    setState(() => _failBusy = true);
    try {
      final RiderDelivery updated = await _repository.failDelivery(
        delivery.id,
        reason: report.failureReason,
      );
      if (!mounted) return;
      setState(() => _finished = updated);
      ref.read(ordersControllerProvider.notifier).clearActive();
      _snack('Delivery marked as failed. Managers have been notified.');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not report the failed delivery. Please try again.');
    } finally {
      if (mounted) setState(() => _failBusy = false);
    }
  }

  Future<void> _markReturned(RiderDelivery delivery) async {
    if (_returnBusy) return;
    setState(() => _returnBusy = true);
    try {
      final RiderDelivery updated = await _repository.markReturned(delivery.id);
      if (!mounted) return;
      setState(() => _finished = updated);
      ref.read(ordersControllerProvider.notifier).clearActive();
      _snack('Return recorded. Managers have been notified.');
      context.go('${AppRoutes.orders}?tab=active');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not record the return. Please try again.');
    } finally {
      if (mounted) setState(() => _returnBusy = false);
    }
  }

  Future<void> _openDirections(RiderDelivery delivery) async {
    final String address = (delivery.deliveryAddress ?? '').trim();
    final bool opened = await ref.read(riderLauncherProvider).openDirections(
          address: address.isEmpty ? (delivery.customerName ?? 'Customer') : address,
          lat: null,
          lng: null,
        );
    if (!opened) {
      _snack('Could not open navigation. ${address.isEmpty ? 'Address not provided' : address}');
    }
  }

  Future<void> _callCustomer(RiderDelivery delivery) async {
    final String phone = (delivery.phone ?? '').trim();
    final bool started = await ref.read(riderLauncherProvider).call(phone);
    if (!started) _snack('Could not start a call. Number: $phone');
  }

  RiderDelivery? _resolveDelivery(OrdersState state) {
    final String wanted = (widget.deliveryId ?? '').trim();
    final RiderDelivery? active = state.active;
    if (active != null && (wanted.isEmpty || active.id == wanted)) return active;
    final RiderDelivery? finished = _finished;
    if (finished != null && (wanted.isEmpty || finished.id == wanted)) return finished;
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final OrdersState state = ref.watch(ordersControllerProvider);
    final RiderDelivery? delivery = _resolveDelivery(state);

    return Scaffold(
      key: const ValueKey<String>('delivery-screen'),
      appBar: AppBar(title: const Text('Delivery')),
      body: SafeArea(top: false, child: _buildBody(state, delivery)),
    );
  }

  Widget _buildBody(OrdersState state, RiderDelivery? delivery) {
    if (delivery == null) {
      if (state.status == OrdersStatus.initial || state.status == OrdersStatus.loading) {
        return const AppLoadingView(message: 'Loading delivery details…');
      }
      if (state.status == OrdersStatus.error) {
        return AppErrorView(
          title: 'Could not load delivery details',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(ordersControllerProvider.notifier).load(),
        );
      }
      return AppEmptyView(
        icon: Icons.delivery_dining_outlined,
        title: 'No active delivery',
        message: 'This delivery is no longer active. Open Orders to see your current trip.',
        actionLabel: 'Open orders',
        onAction: () => context.go('${AppRoutes.orders}?tab=active'),
      );
    }

    final RiderDelivery d = delivery;

    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.lg,
        AppSpacing.xxxl,
      ),
      children: <Widget>[
        _buildHeader(d),
        const SizedBox(height: AppSpacing.lg),
        _buildProgressCard(d),
        const SizedBox(height: AppSpacing.lg),
        _buildCustomerCard(d),
        const SizedBox(height: AppSpacing.lg),
        ..._buildActionSections(d),
      ],
    );
  }

  Widget _buildHeader(RiderDelivery d) {
    final ({String label, AppBadgeTone tone}) badge = _statusStyle(d.status);
    final String number = (d.orderNumber ?? '').trim();
    return Row(
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Text('Delivery management', style: AppTypography.caption),
              const SizedBox(height: 2),
              Text(
                number.isEmpty ? 'Active delivery' : '#$number',
                key: const ValueKey<String>('delivery-order-number'),
                style: AppTypography.heading,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        AppBadge(label: badge.label, tone: badge.tone, icon: Icons.delivery_dining_rounded),
      ],
    );
  }

  Widget _buildProgressCard(RiderDelivery d) {
    final bool proofDone = _proofUrl != null || d.proofOfDeliveryUrl != null;
    final bool deliveredDone = d.isDelivered || d.isPaid;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Delivery steps', style: AppTypography.bodyStrong),
          const SizedBox(height: AppSpacing.md),
          _StepRow(
            label: 'Reached customer',
            done: d.hasReachedCustomer,
            detail: d.reachedCustomerAt == null ? null : formatDateTime(d.reachedCustomerAt!),
          ),
          const SizedBox(height: AppSpacing.sm),
          _StepRow(
            label: 'Delivery OTP verified',
            done: d.isDeliveryVerified,
            detail: d.deliveryOtpVerifiedAt == null ? null : formatDateTime(d.deliveryOtpVerifiedAt!),
          ),
          const SizedBox(height: AppSpacing.sm),
          _StepRow(
            label: 'Proof of delivery',
            done: proofDone,
            detail: proofDone ? 'Photo attached' : 'Optional',
          ),
          const SizedBox(height: AppSpacing.sm),
          _StepRow(
            label: 'Delivered',
            done: deliveredDone,
            detail: d.deliveredAt == null ? null : formatDateTime(d.deliveredAt!),
          ),
        ],
      ),
    );
  }

  Widget _buildCustomerCard(RiderDelivery d) {
    final String number = (d.orderNumber ?? '').trim();
    final String customer = (d.customerName ?? '').trim();
    final String phone = (d.phone ?? '').trim();
    final String address = (d.deliveryAddress ?? '').trim();
    final String notes = (d.deliveryNotes ?? '').trim();
    return AppCard(
      key: const ValueKey<String>('delivery-customer-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                height: 44,
                width: 44,
                decoration: const BoxDecoration(
                  color: AppColors.orangeSoft,
                  borderRadius: AppRadius.smAll,
                ),
                child: const Icon(Icons.person_outline_rounded, color: AppColors.orange),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      customer.isEmpty ? 'Customer' : customer,
                      key: const ValueKey<String>('delivery-customer-name'),
                      style: AppTypography.subheading,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      phone.isEmpty ? 'Not set' : phone,
                      key: const ValueKey<String>('delivery-customer-phone'),
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          _InfoRow(
            icon: Icons.receipt_long_rounded,
            label: 'Order ID',
            value: number.isEmpty ? 'Not available' : '#$number',
          ),
          const SizedBox(height: AppSpacing.sm),
          _InfoRow(
            icon: Icons.location_on_outlined,
            label: 'Delivery address',
            value: address.isEmpty ? 'Address not provided' : address,
            valueKey: const ValueKey<String>('delivery-address'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _InfoRow(
            icon: Icons.sticky_note_2_outlined,
            label: 'Delivery instructions',
            value: notes.isEmpty ? 'No delivery instructions' : notes,
            valueKey: const ValueKey<String>('delivery-instructions'),
          ),
          if (d.items.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            const Text('Items', style: AppTypography.bodyStrong),
            const SizedBox(height: AppSpacing.xs),
            for (final String item in d.items)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const Padding(
                      padding: EdgeInsets.only(top: 1),
                      child: Icon(Icons.check_box_outlined, size: 16, color: AppColors.darkGrey),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(child: Text(item, style: AppTypography.bodyStrong)),
                  ],
                ),
              ),
          ],
          const SizedBox(height: AppSpacing.md),
          Row(
            children: <Widget>[
              AppBadge(
                label: d.payment.label,
                tone: d.payment.isPrepaid ? AppBadgeTone.success : AppBadgeTone.warning,
                icon: d.payment.isPrepaid ? Icons.verified_rounded : Icons.payments_outlined,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  d.payment.isPrepaid
                      ? 'Paid online — nothing to collect'
                      : 'Cash to collect on delivery',
                  style: AppTypography.caption,
                ),
              ),
              Text(formatCurrency(d.payment.amount), style: AppTypography.subheading),
            ],
          ),
          if (d.deliveryDistanceKm != null || d.etaMins != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              children: <Widget>[
                const Icon(Icons.route_rounded, size: 16, color: AppColors.darkGrey),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    <String>[
                      if (d.deliveryDistanceKm != null) formatDistance(d.deliveryDistanceKm!),
                      if (d.etaMins != null) '${d.etaMins} min',
                    ].join(' · '),
                    style: AppTypography.caption,
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          Row(
            children: <Widget>[
              Expanded(
                child: AppButton(
                  key: const ValueKey<String>('delivery-navigate'),
                  label: 'Navigate',
                  icon: Icons.navigation_rounded,
                  variant: AppButtonVariant.secondary,
                  onPressed: () => _openDirections(d),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: AppButton(
                  key: const ValueKey<String>('delivery-call'),
                  label: 'Call customer',
                  icon: Icons.phone_in_talk_outlined,
                  variant: AppButtonVariant.secondary,
                  onPressed: phone.isEmpty ? null : () => _callCustomer(d),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  List<Widget> _buildActionSections(RiderDelivery d) {
    if (d.isPaid) {
      return <Widget>[
        AppCard(
          color: AppColors.successSoft,
          borderColor: AppColors.success,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Row(
                children: <Widget>[
                  const Icon(Icons.check_circle_rounded, color: AppColors.success),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      'Payment collected — trip complete',
                      style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              const Text(
                'Managers have been notified and the order is closed.',
                style: AppTypography.caption,
              ),
              const SizedBox(height: AppSpacing.lg),
              AppButton(
                key: const ValueKey<String>('delivery-back-to-orders'),
                label: 'Back to orders',
                icon: Icons.list_alt_rounded,
                onPressed: () => context.go('${AppRoutes.orders}?tab=active'),
              ),
            ],
          ),
        ),
      ];
    }
    if (d.isFailed) {
      return <Widget>[_buildFailedCard(d)];
    }
    if (d.isDelivered) {
      return <Widget>[_buildPaymentSection(d)];
    }
    if (d.isAssigned) {
      return <Widget>[_buildPickupFirstCard(d)];
    }

    final bool canVerify = d.hasReachedCustomer || d.isDeliveryVerified;
    return <Widget>[
      _buildReachedSection(d),
      if (canVerify) ...<Widget>[
        const SizedBox(height: AppSpacing.lg),
        _buildOtpSection(d),
        const SizedBox(height: AppSpacing.lg),
        _buildProofSection(d),
        const SizedBox(height: AppSpacing.lg),
      ],
      _buildConfirmSection(d),
      const SizedBox(height: AppSpacing.lg),
      _buildFailSection(d),
    ];
  }

  Widget _buildReachedSection(RiderDelivery d) {
    if (d.hasReachedCustomer) {
      return AppCard(
        color: AppColors.successSoft,
        borderColor: AppColors.success,
        child: Row(
          children: <Widget>[
            const Icon(Icons.check_circle_rounded, color: AppColors.success),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'Reached customer',
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Arrival recorded at ${formatDateTime(d.reachedCustomerAt!)}',
                    style: AppTypography.caption,
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Step 1 · Reach the customer', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          const Text(
            'Navigate to the customer and tap below once you have arrived. The delivery OTP is sent to the customer on WhatsApp.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('delivery-reached'),
            label: 'Mark reached customer',
            icon: Icons.location_on_outlined,
            isLoading: _reachedBusy,
            onPressed: _reachedBusy ? null : () => _markReached(d),
          ),
        ],
      ),
    );
  }

  Widget _buildOtpSection(RiderDelivery d) {
    if (d.isDeliveryVerified) {
      return AppCard(
        key: const ValueKey<String>('delivery-otp-verified'),
        color: AppColors.successSoft,
        borderColor: AppColors.success,
        child: Row(
          children: <Widget>[
            const Icon(Icons.verified_rounded, color: AppColors.success),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'Delivery OTP verified',
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                  if (d.deliveryOtpVerifiedAt != null) ...<Widget>[
                    const SizedBox(height: 2),
                    Text(
                      'Verified at ${formatDateTime(d.deliveryOtpVerifiedAt!)}',
                      style: AppTypography.caption,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      );
    }

    final bool canVerify = _otp.text.trim().length == 4 && !_verifyBusy;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Step 2 · Verify delivery OTP', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          const Text(
            'Ask the customer for the 4-digit code sent to them on WhatsApp.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            key: const ValueKey<String>('delivery-otp-input'),
            label: 'Delivery OTP',
            hint: '4-digit code',
            controller: _otp,
            keyboardType: TextInputType.number,
            maxLength: 4,
            inputFormatters: <TextInputFormatter>[FilteringTextInputFormatter.digitsOnly],
            onChanged: (String value) {
              setState(() => _otpError = null);
            },
          ),
          if (_otpError != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Text(
              _otpError!,
              key: const ValueKey<String>('delivery-otp-error'),
              style: AppTypography.caption.copyWith(color: AppColors.error),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('delivery-verify-otp'),
            label: 'Verify OTP',
            icon: Icons.verified_outlined,
            isLoading: _verifyBusy,
            onPressed: canVerify ? () => _verifyOtp(d) : null,
          ),
          const SizedBox(height: AppSpacing.sm),
          AppButton(
            key: const ValueKey<String>('delivery-resend-otp'),
            label: 'Resend OTP',
            icon: Icons.send_rounded,
            variant: AppButtonVariant.ghost,
            isLoading: _resendBusy,
            onPressed: _resendBusy ? null : () => _resendOtp(d),
          ),
          const SizedBox(height: AppSpacing.xs),
          const Text("Didn't get it? Resend the code on WhatsApp.", style: AppTypography.caption),
        ],
      ),
    );
  }

  Widget _buildProofSection(RiderDelivery d) {
    final bool hasProof = _proofUrl != null || d.proofOfDeliveryUrl != null;
    final String label = _proofName == null
        ? 'Proof of delivery photo added'
        : 'Proof of delivery photo added · $_proofName';
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Step 3 · Proof of delivery (optional)', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          if (hasProof) ...<Widget>[
            Row(
              key: const ValueKey<String>('delivery-proof-added'),
              children: <Widget>[
                const Icon(Icons.photo_camera_front_rounded, color: AppColors.success, size: 20),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    label,
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              key: const ValueKey<String>('delivery-proof-add'),
              label: 'Replace photo',
              icon: Icons.add_a_photo_outlined,
              variant: AppButtonVariant.ghost,
              isLoading: _proofBusy,
              onPressed: _proofBusy ? null : () => _addProof(d),
            ),
          ] else ...<Widget>[
            const Text(
              'Take a photo of the handover if you want a record attached to this delivery.',
              style: AppTypography.caption,
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              key: const ValueKey<String>('delivery-proof-add'),
              label: 'Add proof photo',
              icon: Icons.add_a_photo_outlined,
              variant: AppButtonVariant.secondary,
              isLoading: _proofBusy,
              onPressed: _proofBusy ? null : () => _addProof(d),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildConfirmSection(RiderDelivery d) {
    final bool ready = d.isDeliveryVerified && !_confirmBusy;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        AppButton(
          key: const ValueKey<String>('delivery-confirm'),
          label: 'Confirm delivery',
          icon: Icons.check_circle_outline_rounded,
          isLoading: _confirmBusy,
          onPressed: ready ? () => _confirmDelivery(d) : null,
        ),
        if (!d.isDeliveryVerified) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          const Text(
            'Verify the customer delivery OTP to confirm delivery.',
            style: AppTypography.caption,
          ),
        ],
      ],
    );
  }

  Widget _buildFailSection(RiderDelivery d) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        AppButton(
          key: const ValueKey<String>('delivery-fail'),
          label: 'Delivery failed',
          icon: Icons.report_problem_outlined,
          variant: AppButtonVariant.danger,
          isLoading: _failBusy,
          onPressed: _failBusy ? null : () => _reportFailure(d),
        ),
        const SizedBox(height: AppSpacing.sm),
        const Text(
          'Customer not available, refused the order or wrong address — managers are notified.',
          style: AppTypography.caption,
        ),
      ],
    );
  }

  Widget _buildPaymentSection(RiderDelivery d) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Payment', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          Text(
            d.payment.isPrepaid
                ? 'Prepaid order — no cash to collect.'
                : 'Collect ${formatCurrency(d.payment.amount)} from the customer.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('delivery-mark-paid'),
            label: d.payment.isPrepaid ? 'Complete delivery' : 'Mark as paid & complete',
            icon: Icons.payments_rounded,
            isLoading: _paidBusy,
            onPressed: _paidBusy ? null : () => _markPaid(d),
          ),
        ],
      ),
    );
  }

  Widget _buildPickupFirstCard(RiderDelivery d) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Pick up the order first', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          const Text(
            'Collect the packed order from the restaurant counter before heading to the customer.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('delivery-open-pickup'),
            label: 'Open pickup steps',
            icon: Icons.storefront_rounded,
            onPressed: () => context.push('${AppRoutes.pickup}?id=${d.id}'),
          ),
        ],
      ),
    );
  }

  Widget _buildFailedCard(RiderDelivery d) {
    final bool pickedUp = d.needsReturn || d.isReturned;
    final String reason = (d.failureReason ?? '').trim();
    return AppCard(
      color: AppColors.errorSoft,
      borderColor: AppColors.error,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              const Icon(Icons.report_problem_rounded, color: AppColors.error),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  'Delivery failed',
                  style: AppTypography.subheading.copyWith(color: AppColors.error),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            reason.isEmpty ? 'No reason recorded' : reason,
            key: const ValueKey<String>('delivery-failure-reason'),
            style: AppTypography.body,
          ),
          if (pickedUp) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Text(
              d.isReturned
                  ? 'Returned to the restaurant.'
                  : 'Order picked up — return it to the restaurant counter and hand it over to the staff.',
              style: AppTypography.caption,
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          if (d.needsReturn) ...<Widget>[
            AppButton(
              key: const ValueKey<String>('delivery-mark-returned'),
              label: 'Mark returned to restaurant',
              icon: Icons.storefront_rounded,
              isLoading: _returnBusy,
              onPressed: _returnBusy ? null : () => _markReturned(d),
            ),
          ] else if (d.isReturned) ...<Widget>[
            Row(
              key: const ValueKey<String>('delivery-returned'),
              children: <Widget>[
                const Icon(Icons.check_circle_rounded, color: AppColors.success, size: 20),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    'Returned to restaurant',
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            AppButton(
              key: const ValueKey<String>('delivery-back-to-orders'),
              label: 'Back to orders',
              icon: Icons.list_alt_rounded,
              onPressed: () => context.go('${AppRoutes.orders}?tab=active'),
            ),
          ] else ...<Widget>[
            AppButton(
              key: const ValueKey<String>('delivery-back-to-orders'),
              label: 'Back to orders',
              icon: Icons.list_alt_rounded,
              variant: AppButtonVariant.secondary,
              onPressed: () => context.go('${AppRoutes.orders}?tab=active'),
            ),
          ],
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
    this.valueKey,
  });

  final IconData icon;
  final String label;
  final String value;
  final Key? valueKey;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.only(top: 1),
          child: Icon(icon, size: 16, color: AppColors.darkGrey),
        ),
        const SizedBox(width: AppSpacing.sm),
        Expanded(child: Text(label, style: AppTypography.caption)),
        const SizedBox(width: AppSpacing.sm),
        Flexible(
          child: Text(
            value,
            key: valueKey,
            style: AppTypography.bodyStrong,
            textAlign: TextAlign.end,
          ),
        ),
      ],
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({required this.label, required this.done, this.detail});

  final String label;
  final bool done;
  final String? detail;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Icon(
          done ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
          size: 18,
          color: done ? AppColors.success : AppColors.grey400,
        ),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                label,
                style: AppTypography.bodyStrong.copyWith(
                  color: done ? AppColors.black : AppColors.darkGrey,
                ),
              ),
              if (detail != null) ...<Widget>[
                const SizedBox(height: 2),
                Text(detail!, style: AppTypography.caption),
              ],
            ],
          ),
        ),
        if (done)
          const AppBadge(label: 'Done', tone: AppBadgeTone.success)
        else
          const AppBadge(label: 'Pending', tone: AppBadgeTone.neutral),
      ],
    );
  }
}

({String label, AppBadgeTone tone}) _statusStyle(String status) {
  switch (status.trim().toLowerCase()) {
    case 'assigned':
      return (label: 'Assigned', tone: AppBadgeTone.warning);
    case 'picked_up':
      return (label: 'Picked up', tone: AppBadgeTone.orange);
    case 'in_transit':
      return (label: 'On the way', tone: AppBadgeTone.orange);
    case 'delivered':
      return (label: 'Delivered', tone: AppBadgeTone.success);
    case 'paid':
      return (label: 'Paid', tone: AppBadgeTone.success);
    case 'failed':
      return (label: 'Failed', tone: AppBadgeTone.error);
    case 'pending':
      return (label: 'Pending', tone: AppBadgeTone.warning);
    case 'cancelled':
    case 'canceled':
      return (label: 'Cancelled', tone: AppBadgeTone.error);
    default:
      final String text = status.trim().isEmpty ? 'Active' : status.trim().replaceAll('_', ' ');
      return (label: text[0].toUpperCase() + text.substring(1), tone: AppBadgeTone.orange);
  }
}
