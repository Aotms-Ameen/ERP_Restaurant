import 'package:material_ui/material_ui.dart';

/// Reasons a rider can give for a failed delivery (master prompt §8).
///
/// The backend stores `failure_reason` as free text, so the chosen label and
/// optional note are sent as a short human-readable sentence.
enum DeliveryFailureReason {
  customerNotAvailable(
    code: 'customer_not_available',
    label: 'Customer not available',
    description: 'Nobody answered at the delivery address.',
    icon: Icons.door_front_door_outlined,
  ),
  customerUnreachable(
    code: 'customer_unreachable',
    label: 'Customer unreachable',
    description: 'Phone is switched off or not answered.',
    icon: Icons.phone_disabled_rounded,
  ),
  wrongAddress(
    code: 'wrong_address',
    label: 'Wrong address',
    description: 'The address or landmark could not be found.',
    icon: Icons.wrong_location_outlined,
  ),
  refusedDelivery(
    code: 'refused_delivery',
    label: 'Customer refused the order',
    description: 'The customer declined to accept the food.',
    icon: Icons.block_rounded,
  ),
  other(
    code: 'other',
    label: 'Other reason',
    description: 'Anything else — add a short note.',
    icon: Icons.more_horiz_rounded,
  );

  const DeliveryFailureReason({
    required this.code,
    required this.label,
    required this.description,
    required this.icon,
  });

  final String code;
  final String label;
  final String description;
  final IconData icon;
}

/// Result of the failure sheet: chosen reason plus an optional note.
class DeliveryFailureReport {
  const DeliveryFailureReport({required this.reason, this.note});

  final DeliveryFailureReason reason;
  final String? note;

  /// Text sent as `failure_reason` on the delivery row.
  String get failureReason {
    final String? extra = note?.trim();
    if (extra == null || extra.isEmpty) return reason.label;
    return '${reason.label} — $extra';
  }
}
