import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../domain/delivery_failure_reason.dart';

/// Bottom sheet that collects a failed-delivery report. Returns `null` when
/// the rider closes it without reporting.
Future<DeliveryFailureReport?> showDeliveryFailureSheet(
  BuildContext context, {
  String? orderNumber,
  bool needsReturn = false,
}) {
  return showModalBottomSheet<DeliveryFailureReport>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext sheetContext) => _DeliveryFailureSheet(
      orderNumber: orderNumber,
      needsReturn: needsReturn,
    ),
  );
}

class _DeliveryFailureSheet extends StatefulWidget {
  const _DeliveryFailureSheet({this.orderNumber, this.needsReturn = false});

  final String? orderNumber;
  final bool needsReturn;

  @override
  State<_DeliveryFailureSheet> createState() => _DeliveryFailureSheetState();
}

class _DeliveryFailureSheetState extends State<_DeliveryFailureSheet> {
  final TextEditingController _note = TextEditingController();
  DeliveryFailureReason? _selected;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _submit() {
    final DeliveryFailureReason? reason = _selected;
    if (reason == null) return;
    final String note = _note.text.trim();
    Navigator.of(context).pop(
      DeliveryFailureReport(reason: reason, note: note.isEmpty ? null : note),
    );
  }

  @override
  Widget build(BuildContext context) {
    final String number = (widget.orderNumber ?? '').trim();
    final double keyboard = MediaQuery.viewInsetsOf(context).bottom;
    final String subtitle = <String>[
      number.isEmpty
          ? 'Tell us why this delivery could not be completed. Managers are notified.'
          : 'Why could #$number not be delivered? Managers are notified.',
      if (widget.needsReturn)
        'The order has been picked up — after reporting, return it to the restaurant.',
    ].join(' ');

    return Padding(
      key: const ValueKey<String>('delivery-fail-sheet'),
      padding: EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.sm,
        AppSpacing.lg,
        AppSpacing.xl + keyboard,
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              const Text('Delivery failed', style: AppTypography.section),
              const SizedBox(height: AppSpacing.xs),
              Text(subtitle, style: AppTypography.caption),
              const SizedBox(height: AppSpacing.lg),
              for (final DeliveryFailureReason reason in DeliveryFailureReason.values) ...<Widget>[
                _FailureReasonTile(
                  reason: reason,
                  selected: _selected == reason,
                  onTap: () => setState(() => _selected = reason),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
              const SizedBox(height: AppSpacing.xs),
              TextField(
                key: const ValueKey<String>('delivery-fail-note'),
                controller: _note,
                maxLength: 300,
                maxLines: 2,
                minLines: 1,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(
                  labelText: 'Add details (optional)',
                  counterText: '',
                  hintText: 'e.g. Called twice, no answer at the door',
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              Row(
                children: <Widget>[
                  Expanded(
                    child: AppButton(
                      key: const ValueKey<String>('delivery-fail-cancel'),
                      label: 'Cancel',
                      variant: AppButtonVariant.ghost,
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    flex: 2,
                    child: AppButton(
                      key: const ValueKey<String>('delivery-fail-submit'),
                      label: 'Report failed delivery',
                      icon: Icons.report_problem_outlined,
                      variant: AppButtonVariant.danger,
                      onPressed: _selected == null ? null : _submit,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FailureReasonTile extends StatelessWidget {
  const _FailureReasonTile({
    required this.reason,
    required this.selected,
    required this.onTap,
  });

  final DeliveryFailureReason reason;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      key: ValueKey<String>('delivery-fail-reason-${reason.code}'),
      onTap: onTap,
      padding: const EdgeInsets.all(AppSpacing.md),
      color: selected ? AppColors.orangeSoft : AppColors.white,
      borderColor: selected ? AppColors.orange : AppColors.border,
      child: Row(
        children: <Widget>[
          Container(
            height: 40,
            width: 40,
            decoration: BoxDecoration(
              color: selected ? AppColors.white : AppColors.lightGrey,
              borderRadius: AppRadius.smAll,
            ),
            child: Icon(reason.icon, size: 20, color: selected ? AppColors.orange : AppColors.darkGrey),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(reason.label, style: AppTypography.bodyStrong),
                const SizedBox(height: 2),
                Text(reason.description, style: AppTypography.caption),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Icon(
            selected ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded,
            size: 22,
            color: selected ? AppColors.orange : AppColors.grey400,
          ),
        ],
      ),
    );
  }
}
