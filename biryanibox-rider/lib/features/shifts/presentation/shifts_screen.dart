import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_badge.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/section_header.dart';
import '../../../core/widgets/state_views.dart';
import '../application/shifts_controller.dart';
import '../domain/rider_shift.dart';

enum _ShiftScope { today, week, month, all }

extension on _ShiftScope {
  String get label => switch (this) {
        _ShiftScope.today => 'Today',
        _ShiftScope.week => 'Week',
        _ShiftScope.month => 'Month',
        _ShiftScope.all => 'All',
      };
}

ShiftTotals _totalsFor(ShiftSummary summary, _ShiftScope scope) {
  return switch (scope) {
    _ShiftScope.today => summary.today,
    _ShiftScope.week => summary.week,
    _ShiftScope.month => summary.month,
    _ShiftScope.all => summary.all,
  };
}

/// "My shift" screen: start/end the shift, take breaks, see live working
/// minutes, today/week/month working-hour totals and the shift history.
class ShiftsScreen extends ConsumerStatefulWidget {
  const ShiftsScreen({super.key});

  @override
  ConsumerState<ShiftsScreen> createState() => _ShiftsScreenState();
}

class _ShiftsScreenState extends ConsumerState<ShiftsScreen> {
  _ShiftScope _scope = _ShiftScope.today;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(shiftsControllerProvider.notifier).load();
    });
  }

  Future<void> _perform(Future<void> Function(ShiftsController controller) run, String success) async {
    final ShiftsController controller = ref.read(shiftsControllerProvider.notifier);
    await run(controller);
    if (!mounted) return;
    final String message = ref.read(shiftsControllerProvider).actionError ?? success;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final ShiftsState state = ref.watch(shiftsControllerProvider);
    return Scaffold(
      key: const ValueKey('shifts-screen'),
      appBar: AppBar(title: const Text('My shift')),
      body: _buildBody(state),
    );
  }

  Widget _buildBody(ShiftsState state) {
    final ShiftSummary? summary = state.summary;
    if (summary == null) {
      if (state.status == ShiftsStatus.error) {
        return AppErrorView(
          title: 'Could not load your shift',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(shiftsControllerProvider.notifier).load(),
        );
      }
      return const AppLoadingView(message: 'Loading your shift…');
    }

    return RefreshIndicator(
      onRefresh: () => ref.read(shiftsControllerProvider.notifier).refresh(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          _ActiveShiftCard(
            active: summary.active,
            busy: state.isMutating,
            onStart: () => _perform((ShiftsController c) => c.startShift(), 'Shift started.'),
            onBreakStart: () => _perform((ShiftsController c) => c.startBreak(), 'Break started.'),
            onBreakEnd: () => _perform((ShiftsController c) => c.endBreak(), 'Back on shift.'),
            onEnd: () => _perform((ShiftsController c) => c.endShift(), 'Shift ended.'),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Working hours'),
          const SizedBox(height: AppSpacing.md),
          _PeriodSelector(
            selected: _scope,
            onChanged: (_ShiftScope scope) => setState(() => _scope = scope),
          ),
          const SizedBox(height: AppSpacing.md),
          _ShiftTotalsCard(totals: _totalsFor(summary, _scope)),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Shift history'),
          const SizedBox(height: AppSpacing.md),
          if (summary.history.isEmpty)
            const AppCard(
              child: Text('No shifts recorded yet.', style: AppTypography.caption),
            )
          else
            for (final RiderShift shift in summary.history)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.md),
                child: _ShiftHistoryCard(shift: shift),
              ),
        ],
      ),
    );
  }
}

class _ActiveShiftCard extends StatelessWidget {
  const _ActiveShiftCard({
    required this.active,
    required this.busy,
    required this.onStart,
    required this.onBreakStart,
    required this.onBreakEnd,
    required this.onEnd,
  });

  final RiderShift? active;
  final bool busy;
  final VoidCallback onStart;
  final VoidCallback onBreakStart;
  final VoidCallback onBreakEnd;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) {
    final RiderShift? shift = active;
    if (shift == null) {
      return AppCard(
        key: const ValueKey('shifts-active-card'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                const Expanded(child: Text('Off duty', style: AppTypography.subheading)),
                const AppBadge(label: 'Not checked in', tone: AppBadgeTone.neutral),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            const Text(
              'Start your shift to record working hours and breaks.',
              style: AppTypography.caption,
            ),
            const SizedBox(height: AppSpacing.lg),
            AppButton(
              key: const ValueKey('shifts-start'),
              label: 'Start shift',
              icon: Icons.play_arrow_rounded,
              onPressed: busy ? null : onStart,
            ),
          ],
        ),
      );
    }

    final DateTime? checkIn = shift.checkIn;
    return AppCard(
      key: const ValueKey('shifts-active-card'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  shift.onBreak ? 'On break' : 'On shift',
                  style: AppTypography.subheading,
                ),
              ),
              AppBadge(
                label: shift.onBreak ? 'Break' : 'Active',
                tone: shift.onBreak ? AppBadgeTone.warning : AppBadgeTone.success,
                icon: shift.onBreak ? Icons.pause_circle_outline_rounded : Icons.timer_outlined,
              ),
            ],
          ),
          if (checkIn != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text('Started ${formatDateTime(checkIn)}', style: AppTypography.caption),
          ],
          const SizedBox(height: AppSpacing.lg),
          Row(
            children: <Widget>[
              Expanded(
                child: _ShiftMetric(
                  label: 'Working',
                  value: formatDurationMinutes(shift.workingMinutes),
                  valueKey: const ValueKey('shifts-working-minutes'),
                ),
              ),
              const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
              Expanded(
                child: _ShiftMetric(
                  label: 'Break',
                  value: formatDurationMinutes(shift.breakMinutes),
                  valueKey: const ValueKey('shifts-break-minutes'),
                ),
              ),
              const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
              Expanded(
                child: _ShiftMetric(
                  label: 'Total',
                  value: formatDurationMinutes(shift.durationMinutes),
                  valueKey: const ValueKey('shifts-total-minutes'),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          if (shift.onBreak)
            AppButton(
              key: const ValueKey('shifts-break-end'),
              label: 'Resume shift',
              icon: Icons.play_arrow_rounded,
              onPressed: busy ? null : onBreakEnd,
            )
          else
            AppButton(
              key: const ValueKey('shifts-break-start'),
              label: 'Take a break',
              variant: AppButtonVariant.secondary,
              icon: Icons.pause_rounded,
              onPressed: busy ? null : onBreakStart,
            ),
          const SizedBox(height: AppSpacing.sm),
          AppButton(
            key: const ValueKey('shifts-end'),
            label: 'End shift',
            variant: AppButtonVariant.danger,
            icon: Icons.stop_rounded,
            onPressed: busy ? null : onEnd,
          ),
        ],
      ),
    );
  }
}

class _ShiftMetric extends StatelessWidget {
  const _ShiftMetric({required this.label, required this.value, required this.valueKey});

  final String label;
  final String value;
  final Key valueKey;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: <Widget>[
        Text(value, key: valueKey, style: AppTypography.section),
        const SizedBox(height: 2),
        Text(label, style: AppTypography.caption),
      ],
    );
  }
}

class _PeriodSelector extends StatelessWidget {
  const _PeriodSelector({required this.selected, required this.onChanged});

  final _ShiftScope selected;
  final ValueChanged<_ShiftScope> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        for (final _ShiftScope scope in _ShiftScope.values) ...<Widget>[
          if (scope != _ShiftScope.values.first) const SizedBox(width: AppSpacing.sm),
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

  final _ShiftScope scope;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      key: ValueKey('shifts-period-${scope.name}'),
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

class _ShiftTotalsCard extends StatelessWidget {
  const _ShiftTotalsCard({required this.totals});

  final ShiftTotals totals;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        children: <Widget>[
          _TotalsRow(
            label: 'Working time',
            value: formatDurationMinutes(totals.workingMinutes),
            valueKey: const ValueKey('shifts-working-total'),
          ),
          const SizedBox(height: AppSpacing.sm),
          _TotalsRow(
            label: 'Break time',
            value: formatDurationMinutes(totals.breakMinutes),
            valueKey: const ValueKey('shifts-break-total'),
          ),
          const Padding(
            padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
            child: Divider(height: 1, color: AppColors.border),
          ),
          _TotalsRow(
            label: 'Shifts',
            value: '${totals.shifts}',
            valueKey: const ValueKey('shifts-count-total'),
            emphasize: true,
          ),
        ],
      ),
    );
  }
}

class _TotalsRow extends StatelessWidget {
  const _TotalsRow({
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

class _ShiftHistoryCard extends StatelessWidget {
  const _ShiftHistoryCard({required this.shift});

  final RiderShift shift;

  @override
  Widget build(BuildContext context) {
    final DateTime? checkIn = shift.checkIn;
    final DateTime? checkOut = shift.checkOut;
    final String title = shift.date ?? (checkIn == null ? 'Shift' : formatDateTime(checkIn));
    return AppCard(
      key: ValueKey('shift-history-${shift.id}'),
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(title, style: AppTypography.bodyStrong, overflow: TextOverflow.ellipsis),
              ),
              AppBadge(
                label: shift.isActive ? (shift.onBreak ? 'On break' : 'Active') : 'Completed',
                tone: shift.isActive ? AppBadgeTone.orange : AppBadgeTone.success,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            <String>[
              if (checkIn != null) 'In ${formatDateTime(checkIn)}',
              if (checkOut != null) 'Out ${formatDateTime(checkOut)}',
            ].join(' · '),
            style: AppTypography.caption,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            'Working ${formatDurationMinutes(shift.workingMinutes)} · Break ${formatDurationMinutes(shift.breakMinutes)}',
            style: AppTypography.caption,
          ),
        ],
      ),
    );
  }
}
