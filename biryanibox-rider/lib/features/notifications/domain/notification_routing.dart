import '../../../app/router.dart';

/// Orders tab with the Available tab selected (optional auto-accept id).
String ordersRoute({String? acceptDeliveryId}) {
  final String id = (acceptDeliveryId ?? '').trim();
  if (id.isEmpty) return '${AppRoutes.orders}?tab=available';
  return '${AppRoutes.orders}?tab=available&accept=${Uri.encodeQueryComponent(id)}';
}

/// Where a notification (or an FCM push payload) should take the rider.
///
/// Delivery alerts — new requests, chef accepted, counter handover — lead to
/// the Orders tab. A chef-accepted request (`delivery_request`) carries the
/// delivery id so the Orders tab claims it automatically, matching the web
/// Rider Hub `/rider?tab=available&accept=<id>` deep link. Announcements open
/// the notification history. `null` means the notification has no dedicated
/// screen yet; the rider simply stays put.
String? routeForNotification({String? type, String? event, String? deliveryId}) {
  final String eventKey = (event ?? '').trim().toLowerCase();
  if (eventKey == 'delivery_request') {
    return ordersRoute(acceptDeliveryId: deliveryId);
  }
  if (eventKey == 'new_delivery' || eventKey == 'dispatch' || eventKey == 'counter_ready') {
    return ordersRoute();
  }

  final String typeKey = (type ?? '').trim().toLowerCase();
  if (typeKey == 'delivery') return ordersRoute();
  if (typeKey == 'announcement') return AppRoutes.notifications;
  return null;
}

/// True when [route] targets the Orders tab (with or without query params).
bool isOrdersRoute(String? route) {
  if (route == null) return false;
  return route == AppRoutes.orders || route.startsWith('${AppRoutes.orders}?');
}
