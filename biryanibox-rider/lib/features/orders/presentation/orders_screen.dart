import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../app/router.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/widgets/state_views.dart';
import '../application/orders_controller.dart';
import '../domain/rider_delivery.dart';
import 'widgets/delivery_cards.dart';
import 'widgets/reject_reason_sheet.dart';
import 'widgets/request_card.dart';

/// Orders tab sections — mirrors the web Rider Hub tabs.
enum OrdersTab { available, active, history, skipped }

/// Orders tab: open delivery requests (accept / reject with reason), the
/// active trip, delivery history and skipped requests.
///
/// Deep links: `/orders?tab=available&accept=<deliveryId>` claims that request
/// automatically once it appears in the Available list, and
/// `/orders?tab=available&reject=<deliveryId>` skips it (same one-shot rule as
/// the web Rider Hub).
class OrdersScreen extends ConsumerStatefulWidget {
  const OrdersScreen({super.key});

  @override
  ConsumerState<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends ConsumerState<OrdersScreen> {
  static const Duration _pollInterval = Duration(seconds: 15);

  OrdersTab _tab = OrdersTab.available;
  Timer? _ticker;
  Timer? _poller;
  String? _lastRouteKey;
  String? _acceptId;
  String? _rejectId;
  final Set<String> _handledAcceptIds = <String>{};
  final Set<String> _handledRejectIds = <String>{};

  @override
  void initState() {
    super.initState();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _onTick());
    _poller = Timer.periodic(_pollInterval, (_) => _onPoll());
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
  void didChangeDependencies() {
    super.didChangeDependencies();
    final Uri uri = GoRouterState.of(context).uri;
    final String key = uri.toString();
    if (_lastRouteKey == key) return;
    _lastRouteKey = key;

    final String? tabParam = uri.queryParameters['tab'];
    if (tabParam != null) {
      final OrdersTab? parsed = _tabFromParam(tabParam);
      if (parsed != null) _tab = parsed;
    }

    final String acceptParam = (uri.queryParameters['accept'] ?? '').trim();
    final String rejectParam = (uri.queryParameters['reject'] ?? '').trim();
    final bool hasDeepLinkAction =
        (acceptParam.isNotEmpty && acceptParam != _acceptId) ||
            (rejectParam.isNotEmpty && rejectParam != _rejectId);
    if (acceptParam.isNotEmpty && acceptParam != _acceptId) {
      _acceptId = acceptParam;
    }
    if (rejectParam.isNotEmpty && rejectParam != _rejectId) {
      _rejectId = rejectParam;
    }
    // The request may only exist on the server (not in the cached list yet).
    if (hasDeepLinkAction) {
      Future<void>.microtask(() {
        if (!mounted) return;
        final OrdersController controller = ref.read(ordersControllerProvider.notifier);
        if (ref.read(ordersControllerProvider).status == OrdersStatus.initial) {
          controller.load();
        } else {
          controller.refresh();
        }
      });
    }
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _poller?.cancel();
    super.dispose();
  }

  void _onTick() {
    if (!mounted) return;
    if (ref.read(ordersControllerProvider).available.isEmpty) return;
    ref.read(ordersControllerProvider.notifier).tick();
  }

  void _onPoll() {
    if (!mounted) return;
    final OrdersStatus status = ref.read(ordersControllerProvider).status;
    if (status == OrdersStatus.loading || status == OrdersStatus.initial) return;
    ref.read(ordersControllerProvider.notifier).refresh();
  }

  Future<void> _refresh() {
    return ref.read(ordersControllerProvider.notifier).refresh();
  }

  void _selectTab(OrdersTab tab) {
    if (_tab == tab) return;
    setState(() => _tab = tab);
  }

  Future<void> _accept(RiderDelivery delivery) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(ordersControllerProvider.notifier).accept(delivery.id);
      if (!mounted) return;
      _selectTab(OrdersTab.active);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Delivery accepted. Collect from the counter with the pickup OTP.'),
          ),
        );
      // Take the rider straight to the next step: pickup at the counter.
      context.push('${AppRoutes.pickup}?id=${delivery.id}');
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text('Could not accept this delivery. Please try again.')),
        );
    }
  }

  Future<void> _reject(RiderDelivery delivery) async {
    final RejectReason? result = await showRejectReasonSheet(
      context,
      orderNumber: delivery.orderNumber,
    );
    if (result == null || !mounted) return;
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(ordersControllerProvider.notifier).skip(delivery.id, reason: result.reason);
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Order skipped. Managers notified.')));
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text('Could not skip this order. Please try again.')),
        );
    }
  }

  /// One-shot auto-accept for `/orders?tab=available&accept=<id>`: waits until
  /// the request shows up in the Available list, then claims it once.
  void _maybeAutoAccept(OrdersState state) {
    final String? id = _acceptId;
    if (id == null || _handledAcceptIds.contains(id)) return;
    if (state.status != OrdersStatus.ready) return;
    RiderDelivery? target;
    for (final RiderDelivery d in state.available) {
      if (d.id == id) {
        target = d;
        break;
      }
    }
    if (target == null) return;
    _handledAcceptIds.add(id);
    final RiderDelivery delivery = target;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _accept(delivery);
    });
  }

  /// One-shot auto-reject for `/orders?tab=available&reject=<id>`: waits until
  /// the request shows up in the Available list, then skips it once.
  void _maybeAutoReject(OrdersState state) {
    final String? id = _rejectId;
    if (id == null || _handledRejectIds.contains(id)) return;
    if (state.status != OrdersStatus.ready) return;
    RiderDelivery? target;
    for (final RiderDelivery d in state.available) {
      if (d.id == id) {
        target = d;
        break;
      }
    }
    if (target == null) return;
    _handledRejectIds.add(id);
    final RiderDelivery delivery = target;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _autoReject(delivery);
    });
  }

  Future<void> _autoReject(RiderDelivery delivery) async {
    final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(ordersControllerProvider.notifier).skip(
            delivery.id,
            reason: 'Rejected from WhatsApp alert',
          );
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Order rejected. Managers notified.')));
    } on AppException catch (err) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      if (!mounted) return;
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(content: Text('Could not skip this order. Please try again.')),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final OrdersState state = ref.watch(ordersControllerProvider);
    _maybeAutoAccept(state);
    _maybeAutoReject(state);

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.lg,
                AppSpacing.lg,
                AppSpacing.lg,
                AppSpacing.md,
              ),
              child: Row(
                children: <Widget>[
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text('Orders', style: AppTypography.heading),
                        SizedBox(height: 2),
                        Text('Delivery requests and your trips', style: AppTypography.caption),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Refresh orders',
                    onPressed: _refresh,
                    icon: const Icon(Icons.refresh_rounded),
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.lightGrey,
                      shape: const CircleBorder(),
                    ),
                  ),
                ],
              ),
            ),
            _OrdersTabBar(
              selected: _tab,
              counts: <OrdersTab, int>{
                OrdersTab.available: state.available.length,
                OrdersTab.active: state.active == null ? 0 : 1,
                OrdersTab.history: 0,
                OrdersTab.skipped: state.skipped.length,
              },
              onSelected: _selectTab,
            ),
            const SizedBox(height: AppSpacing.sm),
            Expanded(child: _buildTabBody(state)),
          ],
        ),
      ),
    );
  }

  Widget _buildTabBody(OrdersState state) {
    final bool empty = state.available.isEmpty &&
        state.active == null &&
        state.history.isEmpty &&
        state.skipped.isEmpty;
    if (empty && (state.status == OrdersStatus.initial || state.status == OrdersStatus.loading)) {
      return const AppLoadingView(message: 'Loading delivery requests…');
    }
    if (empty && state.status == OrdersStatus.error) {
      return AppErrorView(
        title: 'Could not load orders',
        message: state.error ?? 'Please check your connection and try again.',
        onRetry: () => ref.read(ordersControllerProvider.notifier).load(),
      );
    }

    switch (_tab) {
      case OrdersTab.available:
        return _buildAvailable(state);
      case OrdersTab.active:
        return _buildActive(state);
      case OrdersTab.history:
        return _buildHistory(state);
      case OrdersTab.skipped:
        return _buildSkipped(state);
    }
  }

  Widget _buildAvailable(OrdersState state) {
    if (state.available.isEmpty) {
      return _RefreshableEmpty(
        icon: Icons.inbox_rounded,
        title: 'No available requests',
        message: 'New delivery orders appear here as soon as they are placed. Accept one to reserve it for yourself.',
        onRefresh: _refresh,
      );
    }
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.xxxl,
        ),
        itemCount: state.available.length,
        separatorBuilder: (BuildContext context, int index) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (BuildContext context, int index) {
          final RiderDelivery delivery = state.available[index];
          return RequestCard(
            key: ValueKey<String>('request-${delivery.id}'),
            delivery: delivery,
            isBusy: state.isBusy(delivery.id),
            onAccept: () => _accept(delivery),
            onReject: () => _reject(delivery),
          );
        },
      ),
    );
  }

  Widget _buildActive(OrdersState state) {
    final RiderDelivery? active = state.active;
    if (active == null) {
      return _RefreshableEmpty(
        icon: Icons.delivery_dining_outlined,
        title: 'No active delivery',
        message: 'Accept a request from the Available tab to start a trip.',
        actionLabel: 'Browse available',
        onAction: () => _selectTab(OrdersTab.available),
        onRefresh: _refresh,
      );
    }
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.xxxl,
        ),
        children: <Widget>[
          ActiveDeliveryCard(
            key: ValueKey<String>('active-${active.id}'),
            delivery: active,
            onOpenPickup: () => context.push('${AppRoutes.pickup}?id=${active.id}'),
            onOpenDelivery: () => context.push('${AppRoutes.delivery}?id=${active.id}'),
          ),
        ],
      ),
    );
  }

  Widget _buildHistory(OrdersState state) {
    if (state.history.isEmpty) {
      return _RefreshableEmpty(
        icon: Icons.history_rounded,
        title: 'No completed deliveries yet',
        message: 'Deliveries you finish will appear here.',
        onRefresh: _refresh,
      );
    }
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.xxxl,
        ),
        itemCount: state.history.length,
        separatorBuilder: (BuildContext context, int index) => const SizedBox(height: AppSpacing.sm),
        itemBuilder: (BuildContext context, int index) {
          final RiderDelivery delivery = state.history[index];
          return HistoryDeliveryCard(
            key: ValueKey<String>('history-${delivery.id}'),
            delivery: delivery,
          );
        },
      ),
    );
  }

  Widget _buildSkipped(OrdersState state) {
    if (state.skipped.isEmpty) {
      return _RefreshableEmpty(
        icon: Icons.skip_next_rounded,
        title: 'No skipped orders',
        message: 'Requests you reject will appear here with your reason.',
        onRefresh: _refresh,
      );
    }
    final int count = state.skipped.length;
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.sm,
          AppSpacing.lg,
          AppSpacing.xxxl,
        ),
        children: <Widget>[
          Container(
            margin: const EdgeInsets.only(bottom: AppSpacing.md),
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: 10),
            decoration: const BoxDecoration(
              color: AppColors.errorSoft,
              borderRadius: AppRadius.smAll,
            ),
            child: Row(
              children: <Widget>[
                const Icon(Icons.notifications_active_outlined, size: 16, color: AppColors.error),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    '$count skipped ${count == 1 ? 'order' : 'orders'} — managers have been notified',
                    style: AppTypography.caption.copyWith(
                      color: AppColors.error,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          for (final RiderDelivery delivery in state.skipped)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: SkippedDeliveryCard(
                key: ValueKey<String>('skipped-${delivery.id}'),
                delivery: delivery,
              ),
            ),
        ],
      ),
    );
  }

  static OrdersTab? _tabFromParam(String value) {
    switch (value.trim().toLowerCase()) {
      case 'available':
        return OrdersTab.available;
      case 'active':
        return OrdersTab.active;
      case 'history':
      case 'done':
        return OrdersTab.history;
      case 'skipped':
      case 'rejected':
        return OrdersTab.skipped;
      default:
        return null;
    }
  }
}

class _OrdersTabBar extends StatelessWidget {
  const _OrdersTabBar({
    required this.selected,
    required this.counts,
    required this.onSelected,
  });

  final OrdersTab selected;
  final Map<OrdersTab, int> counts;
  final ValueChanged<OrdersTab> onSelected;

  static const Map<OrdersTab, String> _labels = <OrdersTab, String>{
    OrdersTab.available: 'Available',
    OrdersTab.active: 'Active',
    OrdersTab.history: 'History',
    OrdersTab.skipped: 'Skipped',
  };

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
      child: Row(
        children: <Widget>[
          for (final OrdersTab tab in OrdersTab.values) ...<Widget>[
            _OrdersTabChip(
              key: ValueKey<String>('orders-tab-${tab.name}'),
              label: _labels[tab]!,
              count: counts[tab] ?? 0,
              selected: tab == selected,
              onTap: () => onSelected(tab),
            ),
            if (tab != OrdersTab.values.last) const SizedBox(width: AppSpacing.sm),
          ],
        ],
      ),
    );
  }
}

class _OrdersTabChip extends StatelessWidget {
  const _OrdersTabChip({
    super.key,
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.orange : AppColors.lightGrey,
      borderRadius: AppRadius.pillAll,
      child: InkWell(
        borderRadius: AppRadius.pillAll,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                label,
                style: AppTypography.buttonSmall.copyWith(
                  color: selected ? AppColors.white : AppColors.darkGrey,
                ),
              ),
              if (count > 0) ...<Widget>[
                const SizedBox(width: 6),
                Container(
                  constraints: const BoxConstraints(minWidth: 18),
                  height: 18,
                  padding: const EdgeInsets.symmetric(horizontal: 5),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: selected ? AppColors.white : AppColors.orange,
                    borderRadius: AppRadius.pillAll,
                  ),
                  child: Text(
                    count > 99 ? '99+' : '$count',
                    style: AppTypography.caption.copyWith(
                      color: selected ? AppColors.orange : AppColors.white,
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      height: 1.0,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _RefreshableEmpty extends StatelessWidget {
  const _RefreshableEmpty({
    required this.icon,
    required this.title,
    required this.message,
    required this.onRefresh,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String message;
  final Future<void> Function() onRefresh;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) {
          return SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: constraints.maxHeight),
              child: AppEmptyView(
                icon: icon,
                title: title,
                message: message,
                actionLabel: actionLabel,
                onAction: onAction,
              ),
            ),
          );
        },
      ),
    );
  }
}
