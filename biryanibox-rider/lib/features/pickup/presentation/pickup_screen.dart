import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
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
import '../domain/delivery_issue_type.dart';
import 'widgets/issue_report_sheet.dart';

/// Pickup management (master prompt §7): restaurant details + navigation,
/// "reached restaurant", counter-shared pickup OTP verification, package
/// quantity check, pickup confirmation and issue reporting.
///
/// The plain pickup OTP is never stored or shown by this screen — the counter
/// displays it and the rider types it in.
class PickupScreen extends ConsumerStatefulWidget {
  const PickupScreen({super.key, this.deliveryId});

  final String? deliveryId;

  @override
  ConsumerState<PickupScreen> createState() => _PickupScreenState();
}

class _PickupScreenState extends ConsumerState<PickupScreen> {
  final TextEditingController _otp = TextEditingController();

  bool _reachedBusy = false;
  bool _verifyBusy = false;
  bool _confirmBusy = false;
  bool _issueBusy = false;
  bool _packageChecked = false;
  String? _otpError;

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
      final RiderDelivery updated = await _repository.reachedRestaurant(delivery.id);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      _snack('Restaurant arrival recorded. Ask counter staff for the pickup OTP.');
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
      setState(() => _otpError = 'Enter the 4-digit pickup OTP shown by counter staff.');
      return;
    }
    setState(() {
      _verifyBusy = true;
      _otpError = null;
    });
    try {
      final RiderDelivery updated = await _repository.verifyPickupOtp(delivery.id, code);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      _snack('Pickup OTP verified. Check the package and confirm pickup.');
    } on AppException catch (err) {
      if (mounted) setState(() => _otpError = err.message);
    } catch (_) {
      if (mounted) setState(() => _otpError = 'Could not verify the pickup OTP. Please try again.');
    } finally {
      if (mounted) setState(() => _verifyBusy = false);
    }
  }

  Future<void> _confirmPickup(RiderDelivery delivery) async {
    if (_confirmBusy) return;
    setState(() => _confirmBusy = true);
    try {
      final RiderDelivery updated = await _repository.confirmPickup(delivery.id);
      if (!mounted) return;
      ref.read(ordersControllerProvider.notifier).applyActive(updated);
      _snack('Pickup confirmed. Head to the customer.');
      context.go('${AppRoutes.delivery}?id=${updated.id}');
    } on AppException catch (err) {
      _snack(err.message);
    } catch (_) {
      _snack('Could not confirm pickup. Please try again.');
    } finally {
      if (mounted) setState(() => _confirmBusy = false);
    }
  }

  Future<void> _reportIssue(RiderDelivery delivery) async {
    final DeliveryIssueReport? report = await showIssueReportSheet(
      context,
      orderNumber: delivery.orderNumber,
    );
    if (report == null || !mounted) return;
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    setState(() => _issueBusy = true);
    try {
      await _repository.reportIssue(
        delivery.id,
        issueType: report.type.code,
        description: report.description,
      );
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Issue reported. Managers notified.')));
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Could not report the issue. Please try again.')));
    } finally {
      if (mounted) setState(() => _issueBusy = false);
    }
  }

  Future<void> _openDirections(RiderDelivery delivery) async {
    final RestaurantInfo restaurant = delivery.restaurant;
    final bool opened = await ref.read(riderLauncherProvider).openDirections(
          address: restaurant.address.isEmpty ? restaurant.name : restaurant.address,
          lat: restaurant.lat,
          lng: restaurant.lng,
        );
    if (!opened) {
      _snack('Could not open navigation. ${restaurant.address.isEmpty ? restaurant.name : restaurant.address}');
    }
  }

  Future<void> _callRestaurant(RiderDelivery delivery) async {
    final bool started = await ref.read(riderLauncherProvider).call(delivery.restaurant.phone);
    if (!started) _snack('Could not start a call. Number: ${delivery.restaurant.phone}');
  }

  RiderDelivery? _resolveDelivery(OrdersState state) {
    final RiderDelivery? active = state.active;
    if (active == null) return null;
    final String wanted = (widget.deliveryId ?? '').trim();
    if (wanted.isEmpty || active.id == wanted) return active;
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final OrdersState state = ref.watch(ordersControllerProvider);
    final RiderDelivery? delivery = _resolveDelivery(state);

    return Scaffold(
      key: const ValueKey<String>('pickup-screen'),
      appBar: AppBar(title: const Text('Pickup')),
      body: SafeArea(top: false, child: _buildBody(state, delivery)),
    );
  }

  Widget _buildBody(OrdersState state, RiderDelivery? delivery) {
    if (delivery == null) {
      if (state.status == OrdersStatus.initial || state.status == OrdersStatus.loading) {
        return const AppLoadingView(message: 'Loading pickup details…');
      }
      if (state.status == OrdersStatus.error) {
        return AppErrorView(
          title: 'Could not load pickup details',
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
    final bool reportable = const <String>{'assigned', 'picked_up', 'in_transit'}
        .contains(d.status.trim().toLowerCase());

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
        _buildRestaurantCard(d),
        const SizedBox(height: AppSpacing.lg),
        if (d.isAssigned) ...<Widget>[
          _buildReachedSection(d),
          const SizedBox(height: AppSpacing.lg),
          _buildOtpSection(d),
          const SizedBox(height: AppSpacing.lg),
          _buildPackageCard(d),
          const SizedBox(height: AppSpacing.lg),
          _buildConfirmSection(d),
        ] else
          _buildCompletedCard(d),
        if (reportable) ...<Widget>[
          const SizedBox(height: AppSpacing.lg),
          _buildReportSection(d),
        ],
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
              const Text('Pickup management', style: AppTypography.caption),
              const SizedBox(height: 2),
              Text(
                number.isEmpty ? 'Active delivery' : '#$number',
                key: const ValueKey<String>('pickup-order-number'),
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
    final bool otpDone = d.isPickupVerified || d.waiterDispatched;
    final bool pickedDone = d.pickedUpAt != null || !d.isAssigned;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Pickup steps', style: AppTypography.bodyStrong),
          const SizedBox(height: AppSpacing.md),
          _StepRow(
            label: 'Reached restaurant',
            done: d.hasReachedRestaurant,
            detail: d.reachedRestaurantAt == null ? null : formatDateTime(d.reachedRestaurantAt!),
          ),
          const SizedBox(height: AppSpacing.sm),
          _StepRow(
            label: 'Pickup OTP verified',
            done: otpDone,
            detail: d.pickupOtpVerifiedAt != null
                ? formatDateTime(d.pickupOtpVerifiedAt!)
                : (d.waiterDispatched ? 'Handed over by counter' : null),
          ),
          const SizedBox(height: AppSpacing.sm),
          _StepRow(
            label: 'Package checked & picked up',
            done: pickedDone,
            detail: d.pickedUpAt == null ? null : formatDateTime(d.pickedUpAt!),
          ),
        ],
      ),
    );
  }

  Widget _buildRestaurantCard(RiderDelivery d) {
    final String number = (d.orderNumber ?? '').trim();
    final String phone = d.restaurant.phone.trim();
    final String address = d.restaurant.address.trim();
    return AppCard(
      key: const ValueKey<String>('pickup-restaurant-card'),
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
                child: const Icon(Icons.storefront_rounded, color: AppColors.orange),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      d.restaurant.name,
                      key: const ValueKey<String>('pickup-restaurant-name'),
                      style: AppTypography.subheading,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      address.isEmpty ? 'Address not provided' : address,
                      key: const ValueKey<String>('pickup-restaurant-address'),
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
            icon: Icons.phone_outlined,
            label: 'Restaurant contact',
            value: phone.isEmpty ? 'Not set' : phone,
          ),
          if (d.pickupDistanceKm != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            _InfoRow(
              icon: Icons.route_rounded,
              label: 'Distance to restaurant',
              value: formatDistance(d.pickupDistanceKm!),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: const BoxDecoration(
              color: AppColors.lightGrey,
              borderRadius: AppRadius.smAll,
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Icon(Icons.info_outline_rounded, size: 16, color: AppColors.darkGrey),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    'Pickup instructions: collect the packed order from the counter. Show this order ID and enter the pickup OTP shown on the counter screen.',
                    style: AppTypography.caption,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          Row(
            children: <Widget>[
              Expanded(
                child: AppButton(
                  key: const ValueKey<String>('pickup-navigate'),
                  label: 'Navigate',
                  icon: Icons.navigation_rounded,
                  variant: AppButtonVariant.secondary,
                  onPressed: () => _openDirections(d),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: AppButton(
                  key: const ValueKey<String>('pickup-call'),
                  label: 'Call restaurant',
                  icon: Icons.phone_in_talk_outlined,
                  variant: AppButtonVariant.secondary,
                  onPressed: phone.isEmpty ? null : () => _callRestaurant(d),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildReachedSection(RiderDelivery d) {
    if (d.hasReachedRestaurant) {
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
                    'Reached restaurant',
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Arrival recorded at ${formatDateTime(d.reachedRestaurantAt!)}',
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
          const Text('Step 1 · Reach the restaurant', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          const Text(
            'Tap below once you are at the restaurant so the counter knows you have arrived.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('pickup-reached'),
            label: 'Mark reached restaurant',
            icon: Icons.location_on_outlined,
            isLoading: _reachedBusy,
            onPressed: _reachedBusy ? null : () => _markReached(d),
          ),
        ],
      ),
    );
  }

  Widget _buildOtpSection(RiderDelivery d) {
    if (d.isPickupVerified) {
      return AppCard(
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
                    'Pickup OTP verified',
                    style: AppTypography.bodyStrong.copyWith(color: AppColors.success),
                  ),
                  if (d.pickupOtpVerifiedAt != null) ...<Widget>[
                    const SizedBox(height: 2),
                    Text(
                      'Verified at ${formatDateTime(d.pickupOtpVerifiedAt!)}',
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
          const Text('Step 2 · Verify pickup OTP', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          Text(
            d.waiterDispatched
                ? 'Counter has already marked this order handed over. You can still verify the 4-digit OTP if one was shared.'
                : 'Ask counter staff to show the pickup OTP on their screen, then enter the 4-digit code here.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          AppTextField(
            key: const ValueKey<String>('pickup-otp-input'),
            label: 'Pickup OTP',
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
              key: const ValueKey<String>('pickup-otp-error'),
              style: AppTypography.caption.copyWith(color: AppColors.error),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          AppButton(
            key: const ValueKey<String>('pickup-verify-otp'),
            label: 'Verify OTP',
            icon: Icons.verified_outlined,
            isLoading: _verifyBusy,
            onPressed: canVerify ? () => _verifyOtp(d) : null,
          ),
        ],
      ),
    );
  }

  Widget _buildPackageCard(RiderDelivery d) {
    final bool cleared = d.isPickupVerified || d.waiterDispatched;
    final int count = d.items.length;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Step 3 · Check the package', style: AppTypography.bodyStrong),
          const SizedBox(height: 4),
          const Text(
            'Confirm the bag contains every item before leaving the counter.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.md),
          if (d.items.isEmpty)
            const Text('Match the bag against the order ticket.', style: AppTypography.body)
          else
            for (final String item in d.items)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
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
          const SizedBox(height: AppSpacing.xs),
          CheckboxListTile(
            key: const ValueKey<String>('pickup-package-check'),
            value: _packageChecked,
            onChanged: cleared
                ? (bool? value) => setState(() => _packageChecked = value ?? false)
                : null,
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
            activeColor: AppColors.orange,
            title: const Text('Package quantity checked', style: AppTypography.bodyStrong),
            subtitle: Text(
              cleared
                  ? (count == 0
                      ? 'Items match the order ticket'
                      : '$count ${count == 1 ? 'item' : 'items'} verified')
                  : 'Verify the pickup OTP first',
              style: AppTypography.caption,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildConfirmSection(RiderDelivery d) {
    final bool cleared = d.isPickupVerified || d.waiterDispatched;
    final bool canConfirm = cleared && _packageChecked && !_confirmBusy;
    final String? hint = !cleared
        ? 'Verify the pickup OTP to confirm pickup.'
        : (!_packageChecked ? 'Tick the package check to confirm pickup.' : null);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        AppButton(
          key: const ValueKey<String>('pickup-confirm'),
          label: 'Confirm pickup',
          icon: Icons.check_circle_outline_rounded,
          isLoading: _confirmBusy,
          onPressed: canConfirm ? () => _confirmPickup(d) : null,
        ),
        if (hint != null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          Text(hint, style: AppTypography.caption),
        ],
      ],
    );
  }

  Widget _buildCompletedCard(RiderDelivery d) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              const Icon(Icons.check_circle_rounded, color: AppColors.success),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text('Pickup completed', style: AppTypography.subheading)),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            d.pickedUpAt != null
                ? 'Picked up at ${formatDateTime(d.pickedUpAt!)}. Continue with the delivery.'
                : 'This order has already been picked up.',
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.lg),
          AppButton(
            key: const ValueKey<String>('pickup-continue'),
            label: 'Open delivery',
            icon: Icons.near_me_rounded,
            onPressed: () => context.go('${AppRoutes.delivery}?id=${d.id}'),
          ),
        ],
      ),
    );
  }

  Widget _buildReportSection(RiderDelivery d) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        AppButton(
          key: const ValueKey<String>('pickup-report-issue'),
          label: 'Report an issue',
          variant: AppButtonVariant.secondary,
          icon: Icons.flag_outlined,
          isLoading: _issueBusy,
          onPressed: _issueBusy ? null : () => _reportIssue(d),
        ),
        const SizedBox(height: AppSpacing.sm),
        const Text(
          'Missing items, damaged package, incorrect order or restaurant delay — managers are notified.',
          style: AppTypography.caption,
        ),
      ],
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label;
  final String value;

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
