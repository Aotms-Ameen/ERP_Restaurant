import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../domain/delivery_issue_type.dart';

/// Bottom sheet that collects a pickup issue report. Returns `null` when the
/// rider closes it without reporting.
Future<DeliveryIssueReport?> showIssueReportSheet(
  BuildContext context, {
  String? orderNumber,
}) {
  return showModalBottomSheet<DeliveryIssueReport>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext sheetContext) => _IssueReportSheet(orderNumber: orderNumber),
  );
}

class _IssueReportSheet extends StatefulWidget {
  const _IssueReportSheet({this.orderNumber});

  final String? orderNumber;

  @override
  State<_IssueReportSheet> createState() => _IssueReportSheetState();
}

class _IssueReportSheetState extends State<_IssueReportSheet> {
  final TextEditingController _note = TextEditingController();
  DeliveryIssueType? _selected;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _submit() {
    final DeliveryIssueType? type = _selected;
    if (type == null) return;
    final String note = _note.text.trim();
    Navigator.of(context).pop(
      DeliveryIssueReport(type: type, description: note.isEmpty ? null : note),
    );
  }

  @override
  Widget build(BuildContext context) {
    final String number = (widget.orderNumber ?? '').trim();
    final double keyboard = MediaQuery.viewInsetsOf(context).bottom;

    return Padding(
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
              const Text('Report an issue', style: AppTypography.section),
              const SizedBox(height: AppSpacing.xs),
              Text(
                number.isEmpty
                    ? 'Tell us what is wrong at the counter. Managers are notified.'
                    : 'What is wrong with #$number? Managers and the counter are notified.',
                style: AppTypography.caption,
              ),
              const SizedBox(height: AppSpacing.lg),
              for (final DeliveryIssueType type in DeliveryIssueType.values) ...<Widget>[
                _IssueTypeTile(
                  type: type,
                  selected: _selected == type,
                  onTap: () => setState(() => _selected = type),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
              const SizedBox(height: AppSpacing.xs),
              TextField(
                key: const ValueKey<String>('issue-description'),
                controller: _note,
                maxLength: 300,
                maxLines: 2,
                minLines: 1,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(
                  labelText: 'Add details (optional)',
                  counterText: '',
                  hintText: 'e.g. One biryani pack missing from the bag',
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              Row(
                children: <Widget>[
                  Expanded(
                    child: AppButton(
                      label: 'Cancel',
                      variant: AppButtonVariant.ghost,
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    flex: 2,
                    child: AppButton(
                      key: const ValueKey<String>('issue-submit'),
                      label: 'Report issue',
                      icon: Icons.flag_outlined,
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

class _IssueTypeTile extends StatelessWidget {
  const _IssueTypeTile({required this.type, required this.selected, required this.onTap});

  final DeliveryIssueType type;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      key: ValueKey<String>('issue-type-${type.code}'),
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
            child: Icon(type.icon, size: 20, color: selected ? AppColors.orange : AppColors.darkGrey),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(type.label, style: AppTypography.bodyStrong),
                const SizedBox(height: 2),
                Text(type.description, style: AppTypography.caption),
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
