import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/section_header.dart';
import '../../../core/widgets/state_views.dart';
import '../application/earnings_controller.dart';
import '../domain/rider_earnings.dart';

enum _PeriodScope { today, week, month, all }

extension on _PeriodScope {
  String get label => switch (this) {
        _PeriodScope.today => 'Today',
        _PeriodScope.week => 'Week',
        _PeriodScope.month => 'Month',
        _PeriodScope.all => 'All',
      };
}

EarningsPeriod _periodFor(EarningsSummary summary, _PeriodScope scope) {
  return switch (scope) {
    _PeriodScope.today => summary.today,
    _PeriodScope.week => summary.week,
    _PeriodScope.month => summary.month,
    _PeriodScope.all => summary.all,
  };
}

({String label, AppBadgeTone tone}) _paymentSettlementBadge(String status) {
  switch (status.trim().toLowerCase()) {
    case 'online':
      return (label: 'Online', tone: AppBadgeTone.neutral);
    case 'settled':
      return (label: 'Settled', tone: AppBadgeTone.success);
    case 'mismatch':
      return (label: 'Mismatch', tone: AppBadgeTone.error);
    default:
      return (label: 'Pending', tone: AppBadgeTone.warning);
  }
}

({String label, AppBadgeTone tone}) _handoverBadge(String status) {
  switch (status.trim().toLowerCase()) {
    case 'verified':
      return (label: 'Verified', tone: AppBadgeTone.success);
    case 'mismatch':
      return (label: 'Mismatch', tone: AppBadgeTone.error);
    default:
      return (label: 'Pending', tone: AppBadgeTone.warning);
  }
}

/// Earnings tab: today/week/month/all-time earnings, delivery charges,
/// incentives, bonuses, cash vs online split, settlement position, a simple
/// 7-day chart and the completed-delivery payment history.
class EarningsScreen extends ConsumerStatefulWidget {
  const EarningsScreen({super.key});

  @override
  ConsumerState<EarningsScreen> createState() => _EarningsScreenState();
}

class _EarningsScreenState extends ConsumerState<EarningsScreen> {
  _PeriodScope _scope = _PeriodScope.today;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(earningsControllerProvider.notifier).load();
    });
  }

  Future<void> _openHandoverSheet(
    EarningsSettlement settlement,
    ReconciliationSummary? reconciliation,
  ) async {
    final num suggested = (reconciliation?.unsettledAmount ?? 0) > 0
        ? reconciliation!.unsettledAmount
        : settlement.pendingAmount;
    final bool? submitted = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (BuildContext sheetContext) => _CashHandoverSheet(
        suggestedAmount: suggested,
        unsettledCount: reconciliation?.unsettledCount ?? 0,
      ),
    );
    if (submitted != true || !mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        const SnackBar(content: Text('Cash handover submitted for manager verification.')),
      );
  }

  @override
  Widget build(BuildContext context) {
    final EarningsState state = ref.watch(earningsControllerProvider);
    return Scaffold(
      key: const ValueKey('earnings-screen'),
      appBar: AppBar(title: const Text('Earnings')),
      body: _buildBody(state),
    );
  }

  Widget _buildBody(EarningsState state) {
    final EarningsSummary? summary = state.summary;
    if (summary == null) {
      if (state.status == EarningsStatus.error) {
        return AppErrorView(
          title: 'Could not load your earnings',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(earningsControllerProvider.notifier).load(),
        );
      }
      return const AppLoadingView(message: 'Loading your earnings…');
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(earningsControllerProvider.notifier).refresh(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          _TodayHero(period: summary.today),
          const SizedBox(height: AppSpacing.lg),
          _PeriodTotals(week: summary.week, month: summary.month, all: summary.all),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Last 7 days'),
          const SizedBox(height: AppSpacing.md),
          _DailyChart(days: summary.daily),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Breakdown'),
          const SizedBox(height: AppSpacing.md),
          _PeriodSelector(
            selected: _scope,
            onChanged: (_PeriodScope scope) => setState(() => _scope = scope),
          ),
          const SizedBox(height: AppSpacing.md),
          _BreakdownCard(period: _periodFor(summary, _scope)),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Cash settlement'),
          const SizedBox(height: AppSpacing.md),
          _SettlementCard(
            settlement: summary.settlement,
            reconciliation: state.reconciliation,
            onHandover: () => _openHandoverSheet(summary.settlement, state.reconciliation),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Payment history'),
          const SizedBox(height: AppSpacing.md),
          if (summary.paymentHistory.isEmpty)
            const AppCard(
              child: Text('Completed deliveries will appear here.', style: AppTypography.caption),
            )
          else
            for (final PaymentHistoryItem item in summary.paymentHistory)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.md),
                child: _PaymentHistoryCard(item: item),
              ),
        ],
      ),
    );
  }
}

class _TodayHero extends StatelessWidget {
  const _TodayHero({required this.period});

  final EarningsPeriod period;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      color: AppColors.orange,
      borderColor: AppColors.orange,
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            "Today's earnings",
            style: AppTypography.body.copyWith(color: AppColors.white.withValues(alpha: 0.9)),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            formatCurrency(period.totalEarnings),
            key: const ValueKey('earnings-today-total'),
            style: AppTypography.heading.copyWith(fontSize: 34, color: AppColors.white),
          ),
          const SizedBox(height: AppSpacing.md),
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: <Widget>[
              _HeroChip(icon: Icons.check_circle_outline_rounded, label: '${period.deliveries} completed'),
              _HeroChip(icon: Icons.payments_outlined, label: '${formatCurrency(period.cashCollected)} cash'),
              _HeroChip(
                icon: Icons.account_balance_wallet_outlined,
                label: '${formatCurrency(period.onlinePayments)} online',
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeroChip extends StatelessWidget {
  const _HeroChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.white.withValues(alpha: 0.18),
        borderRadius: AppRadius.pillAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon, size: 14, color: AppColors.white),
          const SizedBox(width: 4),
          Text(
            label,
            style: AppTypography.caption.copyWith(
              color: AppColors.white,
              fontWeight: FontWeight.w600,
              height: 1.1,
            ),
          ),
        ],
      ),
    );
  }
}

class _PeriodTotals extends StatelessWidget {
  const _PeriodTotals({required this.week, required this.month, required this.all});

  final EarningsPeriod week;
  final EarningsPeriod month;
  final EarningsPeriod all;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Row(
        children: <Widget>[
          Expanded(
            child: _TotalTile(
              label: 'This week',
              value: formatCurrency(week.totalEarnings),
              valueKey: const ValueKey('earnings-week-total'),
            ),
          ),
          const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
          Expanded(
            child: _TotalTile(
              label: 'This month',
              value: formatCurrency(month.totalEarnings),
              valueKey: const ValueKey('earnings-month-total'),
            ),
          ),
          const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
          Expanded(
            child: _TotalTile(
              label: 'All time',
              value: formatCurrency(all.totalEarnings),
              valueKey: const ValueKey('earnings-all-total'),
            ),
          ),
        ],
      ),
    );
  }
}

class _TotalTile extends StatelessWidget {
  const _TotalTile({required this.label, required this.value, required this.valueKey});

  final String label;
  final String value;
  final Key valueKey;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        Text(
          value,
          key: valueKey,
          style: AppTypography.section,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        const SizedBox(height: 2),
        Text(label, style: AppTypography.caption),
      ],
    );
  }
}

class _DailyChart extends StatelessWidget {
  const _DailyChart({required this.days});

  final List<EarningsDay> days;

  num get _maxEarnings {
    num max = 0;
    for (final EarningsDay day in days) {
      if (day.earnings > max) max = day.earnings;
    }
    return max;
  }

  @override
  Widget build(BuildContext context) {
    return AppCard(
      key: const ValueKey('earnings-chart'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          const Text('Daily earnings', style: AppTypography.bodyStrong),
          const SizedBox(height: AppSpacing.lg),
          if (days.isEmpty)
            const SizedBox(
              height: 120,
              child: Center(
                child: Text('No deliveries in the last 7 days.', style: AppTypography.caption),
              ),
            )
          else
            SizedBox(
              height: 150,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  for (int i = 0; i < days.length; i++)
                    Expanded(
                      child: _ChartBar(
                        day: days[i],
                        maxEarnings: _maxEarnings,
                        isLatest: i == days.length - 1,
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

class _ChartBar extends StatelessWidget {
  const _ChartBar({required this.day, required this.maxEarnings, required this.isLatest});

  final EarningsDay day;
  final num maxEarnings;
  final bool isLatest;

  @override
  Widget build(BuildContext context) {
    const double maxBarHeight = 88;
    final double ratio = maxEarnings <= 0
        ? 0
        : (day.earnings / maxEarnings).toDouble().clamp(0.0, 1.0).toDouble();
    final double height = day.earnings <= 0 ? 4 : (8 + maxBarHeight * ratio);
    final DateTime? parsed = day.day;
    final String label = parsed == null ? '' : DateFormat('E').format(parsed);

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.end,
        children: <Widget>[
          Text(
            day.earnings <= 0 ? '' : formatCurrency(day.earnings),
            style: AppTypography.caption.copyWith(fontSize: 9, color: AppColors.grey400, height: 1.2),
            maxLines: 1,
            overflow: TextOverflow.clip,
            softWrap: false,
          ),
          const SizedBox(height: 4),
          Container(
            key: ValueKey('earnings-bar-${day.date}'),
            height: height,
            width: double.infinity,
            decoration: BoxDecoration(
              color: day.earnings <= 0
                  ? AppColors.border
                  : (isLatest ? AppColors.orange : AppColors.orange.withValues(alpha: 0.45)),
              borderRadius: const BorderRadius.vertical(top: Radius.circular(6)),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            label,
            style: AppTypography.caption.copyWith(
              color: isLatest ? AppColors.black : AppColors.darkGrey,
              fontWeight: isLatest ? FontWeight.w600 : FontWeight.w400,
            ),
            maxLines: 1,
          ),
        ],
      ),
    );
  }
}

class _PeriodSelector extends StatelessWidget {
  const _PeriodSelector({required this.selected, required this.onChanged});

  final _PeriodScope selected;
  final ValueChanged<_PeriodScope> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        for (final _PeriodScope scope in _PeriodScope.values) ...<Widget>[
          if (scope != _PeriodScope.values.first) const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: _PeriodChip(
              scope: scope,
              selected: scope == selected,
              onTap: () => onChanged(scope),
            ),
          ),
        ],
      ],
    );
  }
}

class _PeriodChip extends StatelessWidget {
  const _PeriodChip({required this.scope, required this.selected, required this.onTap});

  final _PeriodScope scope;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      key: ValueKey('earnings-period-${scope.name}'),
      color: selected ? AppColors.orange : AppColors.lightGrey,
      borderRadius: AppRadius.smAll,
      child: InkWell(
        borderRadius: AppRadius.smAll,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Center(
            child: Text(
              scope.label,
              style: AppTypography.buttonSmall.copyWith(
                fontSize: 13,
                color: selected ? AppColors.white : AppColors.darkGrey,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _BreakdownCard extends StatelessWidget {
  const _BreakdownCard({required this.period});

  final EarningsPeriod period;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        children: <Widget>[
          _BreakdownRow(
            label: 'Delivery charges',
            value: formatCurrency(period.deliveryCharges),
            valueKey: const ValueKey('earnings-charges'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _BreakdownRow(
            label: 'Incentives',
            value: formatCurrency(period.incentives),
            valueKey: const ValueKey('earnings-incentives'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _BreakdownRow(
            label: 'Bonuses',
            value: formatCurrency(period.bonuses),
            valueKey: const ValueKey('earnings-bonuses'),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
            child: Divider(height: 1, color: AppColors.border),
          ),
          _BreakdownRow(
            label: 'Total earnings',
            value: formatCurrency(period.totalEarnings),
            valueKey: const ValueKey('earnings-total'),
            emphasize: true,
          ),
          const SizedBox(height: AppSpacing.sm),
          _BreakdownRow(
            label: 'Cash collected',
            value: formatCurrency(period.cashCollected),
            valueKey: const ValueKey('earnings-cash'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _BreakdownRow(
            label: 'Online payments',
            value: formatCurrency(period.onlinePayments),
            valueKey: const ValueKey('earnings-online'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _BreakdownRow(
            label: 'Completed deliveries',
            value: '${period.deliveries}',
            valueKey: const ValueKey('earnings-deliveries'),
          ),
        ],
      ),
    );
  }
}

class _BreakdownRow extends StatelessWidget {
  const _BreakdownRow({
    required this.label,
    required this.value,
    required this.valueKey,
    this.emphasize = false,
  });

  final String label;
  final String value;
  final Key valueKey;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        Expanded(
          child: Text(label, style: emphasize ? AppTypography.bodyStrong : AppTypography.body),
        ),
        Text(
          value,
          key: valueKey,
          style: emphasize ? AppTypography.subheading : AppTypography.bodyStrong,
        ),
      ],
    );
  }
}

class _SettlementCard extends StatelessWidget {
  const _SettlementCard({
    required this.settlement,
    required this.reconciliation,
    required this.onHandover,
  });

  final EarningsSettlement settlement;
  final ReconciliationSummary? reconciliation;
  final VoidCallback onHandover;

  @override
  Widget build(BuildContext context) {
    final bool hasPending = settlement.pendingAmount > 0;
    final bool canHandOver = (reconciliation?.unsettledAmount ?? 0) > 0 || hasPending;
    final List<SettlementEntry> history = settlement.history.take(5).toList();

    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              const Expanded(
                child: Text('Pending settlement', style: AppTypography.caption),
              ),
              AppBadge(
                label: hasPending ? 'Pending' : 'Settled',
                tone: hasPending ? AppBadgeTone.warning : AppBadgeTone.success,
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            formatCurrency(settlement.pendingAmount),
            key: const ValueKey('earnings-pending-settlement'),
            style: AppTypography.heading.copyWith(
              color: hasPending ? AppColors.warning : AppColors.success,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            'Cash collected ${formatCurrency(settlement.cashCollected)} · Handed over ${formatCurrency(settlement.submittedAmount)}',
            style: AppTypography.caption,
          ),
          if (canHandOver) ...<Widget>[
            if (reconciliation != null && reconciliation!.unsettledCount > 0) ...<Widget>[
              const SizedBox(height: 2),
              Text(
                '${formatCurrency(reconciliation!.unsettledAmount)} across ${reconciliation!.unsettledCount} cash order(s) awaiting handover',
                style: AppTypography.caption,
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            AppButton(
              key: const ValueKey('earnings-handover-button'),
              label: 'Hand over cash',
              icon: Icons.payments_rounded,
              onPressed: onHandover,
            ),
          ],
          const Padding(
            padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
            child: Divider(height: 1, color: AppColors.border),
          ),
          const Text('Handover history', style: AppTypography.bodyStrong),
          const SizedBox(height: AppSpacing.sm),
          if (history.isEmpty)
            const Text('No cash handovers recorded yet.', style: AppTypography.caption)
          else
            for (int i = 0; i < history.length; i++) ...<Widget>[
              if (i > 0)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.sm),
                  child: Divider(height: 1, color: AppColors.border),
                ),
              _SettlementRow(entry: history[i]),
            ],
        ],
      ),
    );
  }
}

class _SettlementRow extends StatelessWidget {
  const _SettlementRow({required this.entry});

  final SettlementEntry entry;

  @override
  Widget build(BuildContext context) {
    final ({String label, AppBadgeTone tone}) badge = _handoverBadge(entry.verificationStatus);
    final DateTime? when = entry.occurredAt;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                '${formatCurrency(entry.submittedAmount)} handed over',
                style: AppTypography.bodyStrong,
              ),
              const SizedBox(height: 2),
              Text(
                <String>[
                  if (when != null) formatDateTime(when),
                  'Collected ${formatCurrency(entry.collectedAmount)}',
                ].join(' · '),
                style: AppTypography.caption,
              ),
              if (entry.notes != null) ...<Widget>[
                const SizedBox(height: 2),
                Text(entry.notes!, style: AppTypography.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
              ],
            ],
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        AppBadge(label: badge.label, tone: badge.tone),
      ],
    );
  }
}

class _PaymentHistoryCard extends StatelessWidget {
  const _PaymentHistoryCard({required this.item});

  final PaymentHistoryItem item;

  @override
  Widget build(BuildContext context) {
    final ({String label, AppBadgeTone tone}) badge = _paymentSettlementBadge(item.settlementStatus);
    final String method = item.isCash ? 'Cash on delivery' : 'Online payment';
    final DateTime? when = item.completedAt;

    return AppCard(
      key: ValueKey('payment-history-${item.deliveryId}'),
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  '#${item.orderNumber ?? 'Delivery'}',
                  style: AppTypography.bodyStrong,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              AppBadge(label: badge.label, tone: badge.tone),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            <String>[method, if (when != null) formatDateTime(when)].join(' · '),
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            children: <Widget>[
              Expanded(
                child: Text('Order ${formatCurrency(item.orderTotal)}', style: AppTypography.caption),
              ),
              Text(
                '+${formatCurrency(item.totalEarning)}',
                style: AppTypography.subheading.copyWith(color: AppColors.success),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Bottom sheet that submits a COD cash handover for manager verification.
class _CashHandoverSheet extends ConsumerStatefulWidget {
  const _CashHandoverSheet({required this.suggestedAmount, required this.unsettledCount});

  final num suggestedAmount;
  final int unsettledCount;

  @override
  ConsumerState<_CashHandoverSheet> createState() => _CashHandoverSheetState();
}

class _CashHandoverSheetState extends ConsumerState<_CashHandoverSheet> {
  late final TextEditingController _amountController;
  late final TextEditingController _notesController;
  String? _localError;

  @override
  void initState() {
    super.initState();
    _amountController = TextEditingController(text: _amountText(widget.suggestedAmount));
    _notesController = TextEditingController();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _notesController.dispose();
    super.dispose();
  }

  String _amountText(num amount) {
    if (amount == amount.roundToDouble()) return amount.round().toString();
    return amount.toString();
  }

  Future<void> _submit() async {
    final num? parsed = num.tryParse(_amountController.text.trim());
    if (parsed == null || parsed < 0 || parsed > 1000000) {
      setState(() => _localError = 'Enter a valid cash amount.');
      return;
    }
    final String notes = _notesController.text.trim();
    setState(() => _localError = null);
    final bool ok = await ref
        .read(earningsControllerProvider.notifier)
        .submitHandover(submittedAmount: parsed, notes: notes.isEmpty ? null : notes);
    if (!mounted || !ok) return;
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final EarningsState state = ref.watch(earningsControllerProvider);
    final String? error = _localError ?? state.handoverError;
    return Padding(
      key: const ValueKey('cash-handover-sheet'),
      padding: EdgeInsets.only(
        left: AppSpacing.lg,
        right: AppSpacing.lg,
        top: AppSpacing.lg,
        bottom: MediaQuery.of(context).viewInsets.bottom + AppSpacing.lg,
      ),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                const Expanded(child: Text('Hand over cash', style: AppTypography.subheading)),
                IconButton(
                  onPressed: state.isSubmittingHandover ? null : () => Navigator.of(context).pop(false),
                  icon: const Icon(Icons.close_rounded),
                  tooltip: 'Close',
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              widget.unsettledCount > 0
                  ? '${widget.unsettledCount} cash order(s) awaiting handover. Enter the amount you are submitting at the counter.'
                  : 'Enter the cash amount you are submitting at the counter.',
              style: AppTypography.caption,
            ),
            const SizedBox(height: AppSpacing.lg),
            AppTextField(
              key: const ValueKey('handover-amount-field'),
              label: 'Amount (₹)',
              controller: _amountController,
              prefixText: '₹ ',
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              onChanged: (_) {
                if (_localError != null) setState(() => _localError = null);
                if (ref.read(earningsControllerProvider).handoverError != null) {
                  ref.read(earningsControllerProvider.notifier).clearHandoverError();
                }
              },
            ),
            const SizedBox(height: AppSpacing.lg),
            AppTextField(
              key: const ValueKey('handover-notes-field'),
              label: 'Notes (optional)',
              hint: 'e.g. Counter closed early',
              controller: _notesController,
              maxLines: 2,
              maxLength: 300,
            ),
            if (error != null) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              Text(
                error,
                key: const ValueKey('handover-error'),
                style: AppTypography.caption.copyWith(color: AppColors.error),
              ),
            ],
            const SizedBox(height: AppSpacing.lg),
            AppButton(
              key: const ValueKey('handover-submit'),
              label: 'Submit handover',
              icon: Icons.payments_rounded,
              isLoading: state.isSubmittingHandover,
              onPressed: _submit,
            ),
          ],
        ),
      ),
    );
  }
}
