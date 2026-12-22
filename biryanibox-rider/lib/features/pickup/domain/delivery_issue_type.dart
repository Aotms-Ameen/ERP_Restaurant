import 'package:material_ui/material_ui.dart';

/// Problems a rider can report at the restaurant counter (master prompt §7,
/// mirrored by `ISSUE_TYPES` in `biryanibox-backend/routes/deliveries.js`).
enum DeliveryIssueType {
  missingItems(
    code: 'missing_items',
    label: 'Missing items',
    description: 'Something from the order is not in the bag.',
    icon: Icons.remove_shopping_cart_outlined,
  ),
  damagedPackage(
    code: 'damaged_package',
    label: 'Damaged package',
    description: 'The packing is spilled, torn or leaking.',
    icon: Icons.broken_image_outlined,
  ),
  wrongOrder(
    code: 'wrong_order',
    label: 'Incorrect order',
    description: 'The items do not match the order ticket.',
    icon: Icons.swap_horiz_rounded,
  ),
  restaurantDelay(
    code: 'restaurant_delay',
    label: 'Restaurant delay',
    description: 'The order is not ready at the counter.',
    icon: Icons.hourglass_bottom_rounded,
  );

  const DeliveryIssueType({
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

/// Result of the issue sheet: chosen type plus an optional note.
class DeliveryIssueReport {
  const DeliveryIssueReport({required this.type, this.description});

  final DeliveryIssueType type;
  final String? description;
}
