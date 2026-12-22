import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/state_views.dart';
import '../application/notification_preferences.dart';
import '../application/notifications_controller.dart';
import '../domain/notification_routing.dart';
import '../domain/rider_notification.dart';

/// Notification history: read/unread state, swipe-to-delete, deep links and
/// the foreground alert preferences (sound / vibration).
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(notificationPreferencesProvider.notifier).load();
      ref.read(notificationsControllerProvider.notifier).load();
    });
  }

  Future<void> _open(RiderNotification item) async {
    if (!item.isRead) {
      await ref.read(notificationsControllerProvider.notifier).markRead(item.id);
    }
    if (!mounted) return;
    final String? route = routeForNotification(type: item.type);
    if (isOrdersRoute(route)) {
      context.go(route!);
    }
  }

  void _openPreferences() {
    unawaited(ref.read(notificationPreferencesProvider.notifier).load());
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (BuildContext sheetContext) {
        return Consumer(
          builder: (BuildContext context, WidgetRef ref, Widget? child) {
            final NotificationPreferences prefs = ref.watch(notificationPreferencesProvider);
            return SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.lg,
                  AppSpacing.xl,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text('Alert preferences', style: AppTypography.section),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      'Applies to alerts while the app is open.',
                      style: AppTypography.caption,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Alert sound', style: AppTypography.bodyStrong),
                      subtitle: const Text(
                        'Play a sound for new notifications',
                        style: AppTypography.caption,
                      ),
                      value: prefs.sound,
                      onChanged: (bool value) =>
                          ref.read(notificationPreferencesProvider.notifier).setSound(value),
                    ),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Vibration', style: AppTypography.bodyStrong),
                      subtitle: const Text(
                        'Vibrate for new notifications',
                        style: AppTypography.caption,
                      ),
                      value: prefs.vibration,
                      onChanged: (bool value) =>
                          ref.read(notificationPreferencesProvider.notifier).setVibration(value),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final NotificationsState state = ref.watch(notificationsControllerProvider);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppColors.white,
        surfaceTintColor: AppColors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: const Text('Notifications', style: AppTypography.section),
        actions: <Widget>[
          if (state.unreadCount > 0)
            TextButton(
              onPressed: () => ref.read(notificationsControllerProvider.notifier).markAllRead(),
              child: Text(
                'Mark all read',
                style: AppTypography.buttonSmall.copyWith(color: AppColors.orange),
              ),
            ),
          IconButton(
            tooltip: 'Alert preferences',
            onPressed: _openPreferences,
            icon: const Icon(Icons.tune_rounded),
          ),
        ],
      ),
      body: _buildBody(state),
    );
  }

  Widget _buildBody(NotificationsState state) {
    if (state.items.isEmpty) {
      if (state.status == NotificationsStatus.loading || state.status == NotificationsStatus.initial) {
        return const AppLoadingView(message: 'Loading notifications…');
      }
      if (state.status == NotificationsStatus.error) {
        return AppErrorView(
          title: 'Could not load notifications',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(notificationsControllerProvider.notifier).load(),
        );
      }
      return RefreshIndicator(
        onRefresh: () => ref.read(notificationsControllerProvider.notifier).refresh(),
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            return SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: const AppEmptyView(
                  icon: Icons.notifications_none_rounded,
                  title: 'No notifications yet',
                  message: 'Delivery requests and announcements will show up here.',
                ),
              ),
            );
          },
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(notificationsControllerProvider.notifier).refresh(),
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        itemCount: state.items.length,
        separatorBuilder: (BuildContext context, int index) =>
            const Divider(height: 1, color: AppColors.border),
        itemBuilder: (BuildContext context, int index) {
          final RiderNotification item = state.items[index];
          return Dismissible(
            key: ValueKey<String>('notification-${item.id}'),
            direction: DismissDirection.endToStart,
            background: Container(
              alignment: Alignment.centerRight,
              color: AppColors.error,
              padding: const EdgeInsets.only(right: AppSpacing.xl),
              child: const Icon(Icons.delete_outline_rounded, color: AppColors.white),
            ),
            onDismissed: (_) =>
                ref.read(notificationsControllerProvider.notifier).delete(item.id),
            child: _NotificationTile(item: item, onTap: () => _open(item)),
          );
        },
      ),
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.item, required this.onTap});

  final RiderNotification item;
  final VoidCallback onTap;

  IconData get _icon {
    switch (item.type.trim().toLowerCase()) {
      case 'delivery':
        return Icons.delivery_dining_rounded;
      case 'announcement':
        return Icons.campaign_rounded;
      default:
        return Icons.notifications_rounded;
    }
  }

  @override
  Widget build(BuildContext context) {
    final bool unread = !item.isRead;
    return Material(
      color: unread ? AppColors.orangeSoft.withValues(alpha: 0.45) : AppColors.white,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.md),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Container(
                height: 42,
                width: 42,
                decoration: BoxDecoration(
                  color: item.type.trim().toLowerCase() == 'delivery'
                      ? AppColors.successSoft
                      : AppColors.orangeSoft,
                  borderRadius: AppRadius.smAll,
                ),
                child: Icon(
                  _icon,
                  size: 20,
                  color: item.type.trim().toLowerCase() == 'delivery'
                      ? AppColors.success
                      : AppColors.orange,
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            item.title,
                            style: AppTypography.bodyStrong.copyWith(
                              fontWeight: unread ? FontWeight.w700 : FontWeight.w500,
                            ),
                          ),
                        ),
                        if (unread)
                          Container(
                            margin: const EdgeInsets.only(left: AppSpacing.sm, top: 5),
                            height: 8,
                            width: 8,
                            decoration: const BoxDecoration(
                              color: AppColors.orange,
                              shape: BoxShape.circle,
                            ),
                          ),
                      ],
                    ),
                    if (item.message.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 3),
                      Text(
                        item.message,
                        style: AppTypography.caption.copyWith(
                          color: AppColors.darkGrey,
                          height: 1.4,
                        ),
                      ),
                    ],
                    if (item.createdAt != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        timeAgo(item.createdAt!),
                        style: AppTypography.caption.copyWith(color: AppColors.grey400),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
