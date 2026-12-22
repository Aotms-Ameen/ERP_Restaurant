import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/formatters.dart';
import '../../../../core/widgets/app_badge.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../domain/rider_delivery.dart';

/// The delivery the rider is currently working on (Active tab).
class ActiveDeliveryCard extends StatelessWidget {
  const ActiveDeliveryCard({
    super.key,
    required this.delivery,
    this.onOpenPickup,
    this.onOpenDelivery,
  });

  final RiderDelivery delivery;

  /// Opens the pickup management screen (restaurant details, OTP, issues).
  final VoidCallback? onOpenPickup;

  /// Opens the delivery management screen (customer details, OTP, proof).
  final VoidCallback? onOpenDelivery;

  @override
  Widget build(BuildContext context) {
    final RiderDelivery d = delivery;
    final ({String label, AppBadgeTone tone}) badge = _statusStyle(d.status);
    final String number = (d.orderNumber ?? '').trim();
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
                      number.isEmpty ? 'Active delivery' : '#$number',
                      style: AppTypography.subheading,
                      overflow: TextOverflow.ellipsis,
                    ),
                    if (d.orderPlacedAt != null) ...<Widget>[
                      const SizedBox(height: 2),
                      Text(
                        'Placed ${formatClockTime(d.orderPlacedAt!)} · ${timeAgo(d.orderPlacedAt!)}',
                        style: AppTypography.caption.copyWith(color: AppColors.grey400),
                      ),
                    ],
                  ],
                ),
              ),
              AppBadge(
                label: badge.label,
                tone: badge.tone,
                icon: Icons.delivery_dining_rounded,
              ),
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
                Expanded(child: Text('Note: ${d.deliveryNotes}', style: AppTypography.caption)),
              ],
            ),
          ],
          if (d.items.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(
              d.items.join(', '),
              style: AppTypography.bodyStrong,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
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
                Text(
                  'Fee ${formatCurrency(d.deliveryFee)}',
                  style: AppTypography.bodyStrong,
                ),
              ],
            ),
          ],
          if (onOpenDelivery != null && !d.isAssigned) ...<Widget>[
            const SizedBox(height: AppSpacing.lg),
            AppButton(
              key: ValueKey<String>('open-delivery-${d.id}'),
              label: d.isDelivered ? 'View delivery' : 'Open delivery',
              icon: Icons.near_me_rounded,
              onPressed: onOpenDelivery,
            ),
          ],
          if (onOpenPickup != null) ...<Widget>[
            SizedBox(
              height: (onOpenDelivery != null && !d.isAssigned)
                  ? AppSpacing.sm
                  : AppSpacing.lg,
            ),
            AppButton(
              key: ValueKey<String>('open-pickup-${d.id}'),
              label: d.isAssigned ? 'Open pickup' : 'View pickup',
              icon: Icons.storefront_rounded,
              variant: d.isAssigned ? AppButtonVariant.primary : AppButtonVariant.secondary,
              onPressed: onOpenPickup,
            ),
          ],
        ],
      ),
    );
  }
}

/// One finished delivery on the History tab.
class HistoryDeliveryCard extends StatelessWidget {
  const HistoryDeliveryCard({super.key, required this.delivery});

  final RiderDelivery delivery;

  @override
  Widget build(BuildContext context) {
    final RiderDelivery d = delivery;
    final bool paid = d.status.trim().toLowerCase() == 'paid';
    final String number = (d.orderNumber ?? '').trim();
    final String address = (d.deliveryAddress ?? '').trim();

    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Row(
        children: <Widget>[
          Container(
            height: 44,
            width: 44,
            decoration: const BoxDecoration(
              color: AppColors.successSoft,
              borderRadius: AppRadius.smAll,
            ),
            child: Icon(
              paid ? Icons.payments_rounded : Icons.check_circle_rounded,
              color: paid ? AppColors.warning : AppColors.success,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Flexible(
                      child: Text(
                        number.isEmpty ? 'Delivery' : '#$number',
                        style: AppTypography.bodyStrong.copyWith(fontWeight: FontWeight.w700),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    AppBadge(
                      label: paid ? 'Paid' : 'Delivered',
                      tone: paid ? AppBadgeTone.warning : AppBadgeTone.success,
                    ),
                  ],
                ),
                if (address.isNotEmpty) ...<Widget>[
                  const SizedBox(height: 3),
                  Text(
                    address,
                    style: AppTypography.caption,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
                if (d.deliveredAt != null) ...<Widget>[
                  const SizedBox(height: 2),
                  Text(
                    formatDateTime(d.deliveredAt!),
                    style: AppTypography.caption.copyWith(color: AppColors.grey400),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              Text(
                '+${formatCurrency(d.deliveryFee)}',
                style: AppTypography.subheading.copyWith(color: AppColors.success),
              ),
              const SizedBox(height: 2),
              Text(
                paid ? 'Paid out' : 'Earned',
                style: AppTypography.caption.copyWith(color: AppColors.grey400),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// One rejected request on the Skipped tab, with the stored reason.
class SkippedDeliveryCard extends StatelessWidget {
  const SkippedDeliveryCard({super.key, required this.delivery});

  final RiderDelivery delivery;

  @override
  Widget build(BuildContext context) {
    final RiderDelivery d = delivery;
    final String number = (d.orderNumber ?? '').trim();
    final String address = (d.deliveryAddress ?? '').trim();
    final String reason = (d.skipReason ?? '').trim();

    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  number.isEmpty ? 'Delivery' : '#$number',
                  style: AppTypography.bodyStrong.copyWith(fontWeight: FontWeight.w700),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              if (d.skippedAt != null)
                Text(
                  timeAgo(d.skippedAt!),
                  style: AppTypography.caption.copyWith(color: AppColors.grey400),
                ),
            ],
          ),
          if (address.isNotEmpty) ...<Widget>[
            const SizedBox(height: 3),
            Text(
              address,
              style: AppTypography.caption,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 6),
            decoration: const BoxDecoration(
              color: AppColors.errorSoft,
              borderRadius: AppRadius.smAll,
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Icon(Icons.info_outline_rounded, size: 15, color: AppColors.error),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    reason.isEmpty ? 'No reason given' : 'Reason: $reason',
                    style: AppTypography.caption.copyWith(color: AppColors.error),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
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
