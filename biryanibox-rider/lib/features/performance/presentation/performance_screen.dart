import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/section_header.dart';
import '../../../core/widgets/state_views.dart';
import '../application/performance_controller.dart';
import '../domain/rider_performance.dart';

enum _PerfScope { today, week, month, all }

extension on _PerfScope {
  String get label => switch (this) {
        _PerfScope.today => 'Today',
        _PerfScope.week => 'Week',
        _PerfScope.month => 'Month',
        _PerfScope.all => 'All',
      };
}

PerformanceBucket _bucketFor(RiderPerformance performance, _PerfScope scope) {
  return switch (scope) {
    _PerfScope.today => performance.today,
    _PerfScope.week => performance.week,
    _PerfScope.month => performance.month,
    _PerfScope.all => performance.all,
  };
}

String _minutesLabel(double minutes) => formatDurationMinutes(minutes.round());

String _ratingLabel(double? rating) => rating == null ? '—' : rating.toStringAsFixed(1);

/// Performance screen: completed and failed deliveries, average delivery time,
/// accepted/rejected requests, customer rating and 30-day attendance.
class PerformanceScreen extends ConsumerStatefulWidget {
  const PerformanceScreen({super.key});

  @override
  ConsumerState<PerformanceScreen> createState() => _PerformanceScreenState();
}

class _PerformanceScreenState extends ConsumerState<PerformanceScreen> {
  _PerfScope _scope = _PerfScope.today;

  @override
  void initState() {
    super.initState();
    Future<void>.microtask(() {
      if (!mounted) return;
      ref.read(performanceControllerProvider.notifier).load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final PerformanceState state = ref.watch(performanceControllerProvider);
    return Scaffold(
      key: const ValueKey('performance-screen'),
      appBar: AppBar(title: const Text('Performance')),
      body: _buildBody(state),
    );
  }

  Widget _buildBody(PerformanceState state) {
    final RiderPerformance? performance = state.performance;
    if (performance == null) {
      if (state.status == PerformanceStatus.error) {
        return AppErrorView(
          title: 'Could not load your performance',
          message: state.error ?? 'Please check your connection and try again.',
          onRetry: () => ref.read(performanceControllerProvider.notifier).load(),
        );
      }
      return const AppLoadingView(message: 'Loading your performance…');
    }

    final PerformanceBucket bucket = _bucketFor(performance, _scope);
    final PerformanceAttendance attendance = performance.attendance;
    return RefreshIndicator(
      onRefresh: () => ref.read(performanceControllerProvider.notifier).refresh(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.lg,
          AppSpacing.xxl,
        ),
        children: <Widget>[
          _RatingHero(performance: performance),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Overview'),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                Row(
                  children: <Widget>[
                    Expanded(
                      child: _Metric(
                        label: 'Completed',
                        value: '${performance.completedDeliveries}',
                        valueKey: const ValueKey('performance-completed'),
                      ),
                    ),
                    const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
                    Expanded(
                      child: _Metric(
                        label: 'Failed',
                        value: '${performance.failedDeliveries}',
                        valueKey: const ValueKey('performance-failed'),
                      ),
                    ),
                  ],
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Divider(height: 1, color: AppColors.border),
                ),
                Row(
                  children: <Widget>[
                    Expanded(
                      child: _Metric(
                        label: 'Acceptance rate',
                        value: '${performance.acceptanceRate.toStringAsFixed(1)}%',
                        valueKey: const ValueKey('performance-acceptance'),
                      ),
                    ),
                    const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
                    Expanded(
                      child: _Metric(
                        label: 'Avg delivery time',
                        value: _minutesLabel(performance.averageDeliveryTimeMins),
                        valueKey: const ValueKey('performance-avg-time'),
                      ),
                    ),
                  ],
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Divider(height: 1, color: AppColors.border),
                ),
                Row(
                  children: <Widget>[
                    Expanded(
                      child: _Metric(
                        label: 'Accepted requests',
                        value: '${performance.acceptedRequests}',
                        valueKey: const ValueKey('performance-accepted'),
                      ),
                    ),
                    const SizedBox(height: 36, child: VerticalDivider(width: 1, color: AppColors.border)),
                    Expanded(
                      child: _Metric(
                        label: 'Rejected requests',
                        value: '${performance.rejectedRequests}',
                        valueKey: const ValueKey('performance-rejected'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Period breakdown'),
          const SizedBox(height: AppSpacing.md),
          _PeriodSelector(
            selected: _scope,
            onChanged: (_PerfScope scope) => setState(() => _scope = scope),
          ),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                _Row(
                  label: 'Completed deliveries',
                  value: '${bucket.completed}',
                  valueKey: const ValueKey('performance-period-completed'),
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Failed deliveries',
                  value: '${bucket.failed}',
                  valueKey: const ValueKey('performance-period-failed'),
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Average delivery time',
                  value: _minutesLabel(bucket.averageDeliveryTimeMins),
                  valueKey: const ValueKey('performance-period-avg-time'),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xxl),
          const SectionHeader(title: 'Attendance (last 30 days)'),
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                _Row(
                  label: 'Attendance rate',
                  value: '${attendance.attendanceRate.toStringAsFixed(1)}%',
                  valueKey: const ValueKey('performance-attendance-rate'),
                  emphasize: true,
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Days worked',
                  value: '${attendance.daysWorkedLast30Days}/30',
                  valueKey: const ValueKey('performance-attendance-days'),
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Shifts',
                  value: '${attendance.shiftsLast30Days}',
                  valueKey: const ValueKey('performance-attendance-shifts'),
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Working time',
                  value: formatDurationMinutes(attendance.workingMinutesLast30Days),
                  valueKey: const ValueKey('performance-attendance-working'),
                ),
                const SizedBox(height: AppSpacing.sm),
                _Row(
                  label: 'Break time',
                  value: formatDurationMinutes(attendance.breakMinutesLast30Days),
                  valueKey: const ValueKey('performance-attendance-break'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RatingHero extends StatelessWidget {
  const _RatingHero({required this.performance});

  final RiderPerformance performance;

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
            'Customer rating',
            style: AppTypography.body.copyWith(color: AppColors.white.withValues(alpha: 0.9)),
          ),
          const SizedBox(height: AppSpacing.xs),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: <Widget>[
              Text(
                _ratingLabel(performance.customerRating),
                key: const ValueKey('performance-rating'),
                style: AppTypography.heading.copyWith(fontSize: 34, color: AppColors.white),
              ),
              const SizedBox(width: AppSpacing.sm),
              const Padding(
                padding: EdgeInsets.only(bottom: 6),
                child: Icon(Icons.star_rounded, color: AppColors.white, size: 24),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: <Widget>[
              _HeroChip(label: '${performance.completedDeliveries} completed'),
              _HeroChip(label: '${performance.acceptedRequests} accepted'),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeroChip extends StatelessWidget {
  const _HeroChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.white.withValues(alpha: 0.18),
        borderRadius: AppRadius.pillAll,
      ),
      child: Text(
        label,
        style: AppTypography.caption.copyWith(
          color: AppColors.white,
          fontWeight: FontWeight.w600,
          height: 1.1,
        ),
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  const _Metric({required this.label, required this.value, required this.valueKey});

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
        Text(label, style: AppTypography.caption, textAlign: TextAlign.center),
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({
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

class _PeriodSelector extends StatelessWidget {
  const _PeriodSelector({required this.selected, required this.onChanged});

  final _PerfScope selected;
  final ValueChanged<_PerfScope> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: <Widget>[
        for (final _PerfScope scope in _PerfScope.values) ...<Widget>[
          if (scope != _PerfScope.values.first) const SizedBox(width: AppSpacing.sm),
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

  final _PerfScope scope;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      key: ValueKey('performance-period-${scope.name}'),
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
