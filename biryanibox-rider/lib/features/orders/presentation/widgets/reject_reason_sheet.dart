import 'package:material_ui/material_ui.dart';

import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';

/// Preset reasons offered when the rider rejects a delivery request.
const List<String> rejectReasonPresets = <String>[
  'Too far from my route',
  'Too many active orders',
  'Vehicle issue',
  'Outside my service area',
];

/// Result of the reject sheet: `reason` is null when the rider confirmed
/// without picking a preset or typing a note.
class RejectReason {
  const RejectReason(this.reason);

  final String? reason;
}

/// Bottom sheet that collects why the rider is skipping a request. Returns
/// `null` when dismissed without confirming.
Future<RejectReason?> showRejectReasonSheet(BuildContext context, {String? orderNumber}) {
  return showModalBottomSheet<RejectReason>(
    context: context,
    isScrollControlled: true,
    builder: (BuildContext sheetContext) => _RejectReasonSheet(orderNumber: orderNumber),
  );
}

class _RejectReasonSheet extends StatefulWidget {
  const _RejectReasonSheet({this.orderNumber});

  final String? orderNumber;

  @override
  State<_RejectReasonSheet> createState() => _RejectReasonSheetState();
}

class _RejectReasonSheetState extends State<_RejectReasonSheet> {
  final TextEditingController _note = TextEditingController();
  String? _selected;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  String? get _reason {
    final String note = _note.text.trim();
    if (note.isNotEmpty) return note;
    return _selected;
  }

  void _selectPreset(String? value) {
    setState(() {
      _selected = value;
      if (value != null) _note.clear();
    });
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
              const Text('Reject request', style: AppTypography.section),
              const SizedBox(height: AppSpacing.xs),
              Text(
                number.isEmpty
                    ? 'Tell us why you cannot take this order. Managers are notified.'
                    : 'Why are you skipping #$number? Managers are notified.',
                style: AppTypography.caption,
              ),
              const SizedBox(height: AppSpacing.lg),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: <Widget>[
                  for (final String reason in rejectReasonPresets)
                    ChoiceChip(
                      label: Text(reason),
                      selected: _selected == reason,
                      onSelected: (bool selected) => _selectPreset(selected ? reason : null),
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.md),
              TextField(
                controller: _note,
                maxLength: 200,
                maxLines: 2,
                minLines: 1,
                textCapitalization: TextCapitalization.sentences,
                onChanged: (_) => setState(() {
                  if (_note.text.trim().isNotEmpty) _selected = null;
                }),
                decoration: const InputDecoration(
                  labelText: 'Other reason (optional)',
                  counterText: '',
                  hintText: 'e.g. Bike broke down on the way',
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
                      key: const ValueKey<String>('confirm-reject'),
                      label: 'Reject request',
                      icon: Icons.close_rounded,
                      onPressed: () => Navigator.of(context).pop(RejectReason(_reason)),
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
