import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/section_header.dart';
import '../../../core/widgets/state_views.dart';
import '../../../core/widgets/stat_card.dart';
import '../../notifications/application/notification_preferences.dart';
import '../../notifications/application/notifications_controller.dart';
import '../application/dashboard_controller.dart';
import '../domain/dashboard_summary.dart';

/// Home tab — live rider dashboard backed by
/// `GET /api/deliveries/dashboard-summary` and kept fresh by pushes and
/// pull-to-refresh.
class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(notificationPreferencesProvider.notifier).load();
      ref.read(dashboardControllerProvider.notifier).load();
    });
  }

  Future<void> _setOnline(bool value) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(dashboardControllerProvider.notifier).setOnline(value);
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final DashboardState state = ref.watch(dashboardControllerProvider);
    final int unread = ref.watch(
      notificationsControllerProvider.select((NotificationsState s) => s.unreadCount),
    );

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _buildBody(state, unread),
      ),
    );
  }

  Widget _buildBody(DashboardState state, int unread) {
    final DashboardSummary? summary = state.summary;
    if (summary == null) {
      if (state.status == DashboardStatus.error) {
        return AppErrorView(
          title: 'Could not load your dashboard',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(dashboardControllerProvider.notifier).load(),
        );
      }
      return const AppLoadingView(message: 'Loading your dashboard…');
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(dashboardControllerProvider.notifier).refresh(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          _DashboardHeader(
            name: summary.rider.name,
            unreadCount: unread,
            onOpenNotifications: () => context.push(AppRoutes.notifications),
            onOpenProfile: () => context.go(AppRoutes.profile),
          ),
          const SizedBox(height: AppSpacing.xl),
          _OnlineCard(
            isOnline: summary.rider.isOnline,
            isSaving: state.isTogglingOnline,
            onChanged: _setOnline,
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Today at a glance'),
          const SizedBox(height: AppSpacing.md),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: AppSpacing.md,
            crossAxisSpacing: AppSpacing.md,
            childAspectRatio: 1.15,
            children: <Widget>[
              StatCard(
                label: "Today's earnings",
                value: formatCurrency(summary.today.earnings),
                icon: Icons.currency_rupee_rounded,
                accent: AppColors.orange,
              ),
              StatCard(
                label: 'Completed deliveries',
                value: '${summary.totals.deliveries}',
                icon: Icons.check_circle_outline_rounded,
                accent: AppColors.success,
              ),
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => context.go(AppRoutes.orders),
                child: StatCard(
                  label: 'Pending requests',
                  value: '${summary.availableCount}',
                  icon: Icons.pending_actions_rounded,
                  accent: AppColors.warning,
                ),
              ),
              StatCard(
                label: 'Distance travelled',
                value: formatDistance(summary.totals.distanceKm),
                icon: Icons.route_rounded,
                accent: AppColors.black,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Active delivery'),
          const SizedBox(height: AppSpacing.md),
          if (summary.activeDelivery != null)
            _ActiveDeliveryCard(
              delivery: summary.activeDelivery!,
              onView: () {
                final ActiveDelivery d = summary.activeDelivery!;
                if (d.status.trim().toLowerCase() == 'assigned') {
                  context.push('${AppRoutes.pickup}?id=${d.id}');
                } else {
                  context.push('${AppRoutes.delivery}?id=${d.id}');
                }
              },
            )
          else
            _NoActiveDeliveryCard(onViewRequests: () => context.go(AppRoutes.orders)),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Performance'),
          const SizedBox(height: AppSpacing.md),
          _PerformanceCard(
            deliveries: summary.totals.deliveries,
            skipped: summary.totals.skipped,
            rating: summary.rider.driverRating,
            onTap: () => context.push(AppRoutes.performance),
          ),
        ],
      ),
    );
  }
}

class _DashboardHeader extends StatelessWidget {
  const _DashboardHeader({
    required this.name,
    required this.unreadCount,
    required this.onOpenNotifications,
    required this.onOpenProfile,
  });

  final String name;
  final int unreadCount;
  final VoidCallback onOpenNotifications;
  final VoidCallback onOpenProfile;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(greetingForHour(DateTime.now().hour), style: AppTypography.caption),
              const SizedBox(height: 2),
              Text(
                name,
                style: AppTypography.heading,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
        Stack(
          clipBehavior: Clip.none,
          children: <Widget>[
            IconButton(
              tooltip: 'Notifications',
              onPressed: onOpenNotifications,
              icon: const Icon(Icons.notifications_none_rounded),
              style: IconButton.styleFrom(
                backgroundColor: AppColors.lightGrey,
                shape: const CircleBorder(),
              ),
            ),
            if (unreadCount > 0)
              Positioned(
                right: 4,
                top: 4,
                child: Container(
                  key: const ValueKey('notifications-badge'),
                  constraints: const BoxConstraints(minWidth: 18),
                  height: 18,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.orange,
                    borderRadius: AppRadius.pillAll,
                  ),
                  child: Text(
                    unreadCount > 9 ? '9+' : '$unreadCount',
                    style: AppTypography.caption.copyWith(
                      color: AppColors.white,
                      fontWeight: FontWeight.w700,
                      height: 1.0,
                      fontSize: 10,
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(width: AppSpacing.sm),
        Tooltip(
          message: 'Profile',
          child: GestureDetector(
            onTap: onOpenProfile,
            child: CircleAvatar(
              radius: 20,
              backgroundColor: AppColors.orangeSoft,
              child: Text(
                _initials(name),
                style: AppTypography.bodyStrong.copyWith(
                  color: AppColors.orange,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  static String _initials(String name) {
    final List<String> parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((String part) => part.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'R';
    final String first = parts.first[0];
    final String second = parts.length > 1 ? parts[1][0] : '';
    return (first + second).toUpperCase();
  }
}

class _OnlineCard extends StatelessWidget {
  const _OnlineCard({
    required this.isOnline,
    required this.isSaving,
    required this.onChanged,
  });

  final bool isOnline;
  final bool isSaving;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Row(
        children: <Widget>[
          Container(
            height: 44,
            width: 44,
            decoration: BoxDecoration(
              color: isOnline ? AppColors.successSoft : AppColors.lightGrey,
              borderRadius: AppRadius.smAll,
            ),
            child: Icon(
              isOnline ? Icons.wifi_tethering_rounded : Icons.wifi_tethering_off_rounded,
              color: isOnline ? AppColors.success : AppColors.darkGrey,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  isOnline ? 'You are online' : 'You are offline',
                  style: AppTypography.subheading,
                ),
                const SizedBox(height: 2),
                Text(
                  isOnline
                      ? 'You will receive new delivery requests.'
                      : 'Go online to start receiving requests.',
                  style: AppTypography.caption,
                ),
              ],
            ),
          ),
          Switch(
            key: const ValueKey('online-switch'),
            value: isOnline,
            onChanged: isSaving ? null : onChanged,
          ),
        ],
      ),
    );
  }
}

class _ActiveDeliveryCard extends StatelessWidget {
  const _ActiveDeliveryCard({required this.delivery, required this.onView});

  final ActiveDelivery delivery;
  final VoidCallback onView;

  @override
  Widget build(BuildContext context) {
    final ({String label, AppBadgeTone tone}) badge = _statusStyle(delivery.status);
    final String? customer = delivery.customerName;
    final String? address = delivery.deliveryAddress;

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  '#${delivery.orderNumber ?? 'Delivery'}',
                  style: AppTypography.subheading,
                  overflow: TextOverflow.ellipsis,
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
          const _RouteLine(
            icon: Icons.storefront_rounded,
            title: 'BiryaniBox Kitchen',
            subtitle: 'Pickup · Collect from the kitchen counter',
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
            title: customer == null || customer.isEmpty ? 'Customer' : 'Customer · $customer',
            subtitle: 'Drop · ${address == null || address.isEmpty ? 'Address not provided' : address}',
          ),
          if (delivery.deliveryNotes != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Icon(Icons.sticky_note_2_outlined, size: 16, color: AppColors.darkGrey),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text('Note: ${delivery.deliveryNotes}', style: AppTypography.caption),
                ),
              ],
            ),
          ],
          if (delivery.items.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(
              delivery.items.join(', '),
              style: AppTypography.bodyStrong,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ],
          if (delivery.orderTotal != null || delivery.paymentMethod != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    paymentMethodLabel(delivery.paymentMethod),
                    style: AppTypography.caption,
                  ),
                ),
                if (delivery.orderTotal != null)
                  Text(
                    formatCurrency(delivery.orderTotal!),
                    style: AppTypography.subheading,
                  ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.lg),
          AppButton(
            label: 'View delivery',
            icon: Icons.near_me_rounded,
            onPressed: onView,
          ),
        ],
      ),
    );
  }
}

class _NoActiveDeliveryCard extends StatelessWidget {
  const _NoActiveDeliveryCard({required this.onViewRequests});

  final VoidCallback onViewRequests;

  @override
  Widget build(BuildContext context) {
    return AppCard(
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
                  color: AppColors.lightGrey,
                  borderRadius: AppRadius.smAll,
                ),
                child: const Icon(Icons.delivery_dining_outlined, color: AppColors.darkGrey),
              ),
              const SizedBox(width: AppSpacing.md),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text('No active delivery', style: AppTypography.subheading),
                    SizedBox(height: 2),
                    Text(
                      'New requests appear here when the kitchen dispatches them to you.',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          AppButton(
            label: 'View requests',
            variant: AppButtonVariant.secondary,
            icon: Icons.pending_actions_rounded,
            onPressed: onViewRequests,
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

class _PerformanceCard extends StatelessWidget {
  const _PerformanceCard({
    required this.deliveries,
    required this.skipped,
    required this.rating,
    required this.onTap,
  });

  final int deliveries;
  final int skipped;
  final double? rating;
  final VoidCallback onTap;

  String get _acceptance {
    final int considered = deliveries + skipped;
    if (considered == 0) return '—';
    return '${((deliveries / considered) * 100).round()}%';
  }

  @override
  Widget build(BuildContext context) {
    return AppCard(
      key: const ValueKey('dashboard-performance-card'),
      onTap: onTap,
      child: Row(
        children: <Widget>[
          Expanded(child: _MetricTile(label: 'Completed', value: '$deliveries')),
          const _MetricDivider(),
          Expanded(child: _MetricTile(label: 'Acceptance', value: _acceptance)),
          const _MetricDivider(),
          Expanded(
            child: _MetricTile(
              label: 'Rating',
              value: rating == null ? '—' : rating!.toStringAsFixed(1),
            ),
          ),
        ],
      ),
    );
  }
}

class _MetricDivider extends StatelessWidget {
  const _MetricDivider();

  @override
  Widget build(BuildContext context) {
    return const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border));
  }
}

class _MetricTile extends StatelessWidget {
  const _MetricTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        Text(value, style: AppTypography.section),
        const SizedBox(height: 2),
        Text(label, style: AppTypography.caption),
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
