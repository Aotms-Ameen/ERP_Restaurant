import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/app_badge.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../domain/rider_delivery.dart';

/// One open delivery request on the Available tab: order id, restaurant pickup
/// info, customer drop, pickup/delivery distances, ETA, payment and a live
/// countdown driven by the server's `seconds_to_expiry`.
class RequestCard extends StatelessWidget {
  const RequestCard({
    super.key,
    required this.delivery,
    required this.isBusy,
    required this.onAccept,
    required this.onReject,
  });

  final RiderDelivery delivery;
  final bool isBusy;
  final VoidCallback onAccept;
  final VoidCallback onReject;

  @override
  Widget build(BuildContext context) {
    final RiderDelivery d = delivery;
    final int? seconds = d.secondsToExpiry;
    final bool urgent = seconds != null && seconds <= 30;
    final String orderNumber = (d.orderNumber ?? '').trim();
    final String customer = (d.customerName ?? '').trim();
    final String address = (d.deliveryAddress ?? '').trim();

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      orderNumber.isEmpty ? 'Delivery request' : '#$orderNumber',
                      style: AppTypography.subheading,
                      overflow: TextOverflow.ellipsis,
                    ),
                    if (d.orderPlacedAt != null) ...<Widget>[
                      const SizedBox(height: 2),
                      Row(
                        children: <Widget>[
                          const Icon(Icons.schedule_rounded, size: 13, color: AppColors.grey400),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              'Placed ${formatClockTime(d.orderPlacedAt!)} · ${timeAgo(d.orderPlacedAt!)}',
                              style: AppTypography.caption.copyWith(color: AppColors.grey400),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              if (seconds != null) ...<Widget>[
                const SizedBox(width: AppSpacing.sm),
                _CountdownBadge(
                  key: ValueKey<String>('request-countdown-${d.id}'),
                  seconds: seconds,
                  urgent: urgent,
                ),
              ],
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          _RouteLine(
            icon: Icons.storefront_rounded,
            title: d.restaurant.name,
            subtitle: d.restaurant.address.isEmpty
                ? 'Pickup from the restaurant counter'
                : d.restaurant.address,
          ),
          const Padding(
            padding: EdgeInsets.only(left: 9),
            child: SizedBox(
              height: 18,
              child: VerticalDivider(width: 2, thickness: 1.5, color: AppColors.border),
            ),
          ),
          _RouteLine(
            icon: Icons.location_on_rounded,
            title: customer.isEmpty ? 'Customer' : 'Customer · $customer',
            subtitle: address.isEmpty ? 'Address not provided' : address,
          ),
          if (d.deliveryNotes != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Icon(Icons.sticky_note_2_outlined, size: 16, color: AppColors.darkGrey),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text('Note: ${d.deliveryNotes}', style: AppTypography.caption),
                ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
            decoration: const BoxDecoration(
              color: AppColors.lightGrey,
              borderRadius: AppRadius.smAll,
            ),
            child: Row(
              children: <Widget>[
                Expanded(
                  child: _MetaTile(
                    label: 'Pickup',
                    value: d.pickupDistanceKm == null ? '—' : formatDistance(d.pickupDistanceKm!),
                  ),
                ),
                const _MetaDivider(),
                Expanded(
                  child: _MetaTile(
                    label: 'Delivery',
                    value: d.deliveryDistanceKm == null ? '—' : formatDistance(d.deliveryDistanceKm!),
                  ),
                ),
                const _MetaDivider(),
                Expanded(
                  child: _MetaTile(
                    label: 'ETA',
                    value: d.etaMins == null ? '—' : '${d.etaMins} min',
                  ),
                ),
              ],
            ),
          ),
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
          const SizedBox(height: AppSpacing.lg),
          Row(
            children: <Widget>[
              Expanded(
                child: AppButton(
                  key: ValueKey<String>('accept-${d.id}'),
                  label: 'Accept',
                  icon: Icons.check_rounded,
                  isLoading: isBusy,
                  onPressed: isBusy ? null : onAccept,
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: AppButton(
                  key: ValueKey<String>('reject-${d.id}'),
                  label: 'Reject',
                  icon: Icons.close_rounded,
                  variant: AppButtonVariant.secondary,
                  onPressed: isBusy ? null : onReject,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CountdownBadge extends StatelessWidget {
  const _CountdownBadge({super.key, required this.seconds, required this.urgent});

  final int seconds;
  final bool urgent;

  @override
  Widget build(BuildContext context) {
    final AppBadgeTone tone = urgent
        ? AppBadgeTone.error
        : (seconds <= 60 ? AppBadgeTone.warning : AppBadgeTone.orange);
    return AppBadge(
      label: formatCountdown(seconds),
      tone: tone,
      icon: Icons.timer_outlined,
    );
  }
}

class _RouteLine extends StatelessWidget {
  const _RouteLine({required this.icon, required this.title, required this.subtitle});

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.only(top: 2),
          child: Icon(icon, size: 18, color: AppColors.darkGrey),
        ),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(title, style: AppTypography.bodyStrong),
              const SizedBox(height: 2),
              Text(subtitle, style: AppTypography.caption),
            ],
          ),
        ),
      ],
    );
  }
}

class _MetaTile extends StatelessWidget {
  const _MetaTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        Text(
          value,
          style: AppTypography.bodyStrong.copyWith(fontWeight: FontWeight.w700),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 2),
        Text(label, style: AppTypography.caption.copyWith(color: AppColors.grey400)),
      ],
    );
  }
}

class _MetaDivider extends StatelessWidget {
  const _MetaDivider();

  @override
  Widget build(BuildContext context) {
    return const SizedBox(height: 28, child: VerticalDivider(width: 1, color: AppColors.border));
  }
}
