/// Delivery requests and trips the rider app renders on the Orders tab.
///
/// Mirrors the rows returned by `GET /api/deliveries/available`,
/// `/my-active`, `/completed` and `/my-skipped`, including the request-card
/// decorations added for the rider app: restaurant pickup info, pickup and
/// delivery distances, ETA, payment summary and the expiry countdown.
class RiderDelivery {
  const RiderDelivery({
    required this.id,
    required this.status,
    this.orderNumber,
    this.customerName,
    this.phone,
    this.deliveryAddress,
    this.deliveryNotes,
    this.deliveryFee = 0,
    this.deliveryDistanceKm,
    this.pickupDistanceKm,
    this.etaMins,
    this.payment = const DeliveryPayment(),
    this.orderTotal,
    this.expiresAt,
    this.secondsToExpiry,
    this.orderPlacedAt,
    this.deliveredAt,
    this.skipReason,
    this.skippedAt,
    this.waiterDispatched = false,
    this.reachedRestaurantAt,
    this.pickupOtpVerifiedAt,
    this.pickedUpAt,
    this.reachedCustomerAt,
    this.deliveryOtpVerifiedAt,
    this.proofOfDeliveryUrl,
    this.failureReason,
    this.returnStatus,
    this.items = const <String>[],
    this.restaurant = const RestaurantInfo(),
  });

  final String id;
  final String status;
  final String? orderNumber;
  final String? customerName;
  final String? phone;
  final String? deliveryAddress;
  final String? deliveryNotes;
  final num deliveryFee;
  final double? deliveryDistanceKm;
  final double? pickupDistanceKm;
  final int? etaMins;
  final DeliveryPayment payment;
  final num? orderTotal;
  final DateTime? expiresAt;
  final int? secondsToExpiry;
  final DateTime? orderPlacedAt;
  final DateTime? deliveredAt;
  final String? skipReason;
  final DateTime? skippedAt;

  /// Counter handover flag (web Rider Hub dispatch). A verified pickup OTP is
  /// treated as an equivalent handover on the backend.
  final bool waiterDispatched;
  final DateTime? reachedRestaurantAt;
  final DateTime? pickupOtpVerifiedAt;
  final DateTime? pickedUpAt;
  final DateTime? reachedCustomerAt;
  final DateTime? deliveryOtpVerifiedAt;
  final String? proofOfDeliveryUrl;
  final String? failureReason;

  /// `return_initiated` when a picked-up order failed and must go back to the
  /// restaurant, `returned` once it has been handed back.
  final String? returnStatus;
  final List<String> items;
  final RestaurantInfo restaurant;

  bool get isAssigned => status.trim().toLowerCase() == 'assigned';
  bool get hasReachedRestaurant => reachedRestaurantAt != null;
  bool get isPickupVerified => pickupOtpVerifiedAt != null;

  bool get isPickedUp => status.trim().toLowerCase() == 'picked_up';
  bool get isOutForDelivery =>
      const <String>{'picked_up', 'in_transit'}.contains(status.trim().toLowerCase());
  bool get hasReachedCustomer => reachedCustomerAt != null;
  bool get isDeliveryVerified => deliveryOtpVerifiedAt != null;
  bool get isDelivered => status.trim().toLowerCase() == 'delivered';
  bool get isPaid => status.trim().toLowerCase() == 'paid';
  bool get isFailed => status.trim().toLowerCase() == 'failed';
  bool get isReturned => returnStatus == 'returned';
  bool get needsReturn => returnStatus == 'return_initiated';

  RiderDelivery copyWith({
    String? status,
    int? secondsToExpiry,
    String? skipReason,
    DateTime? skippedAt,
    DateTime? deliveredAt,
    bool? waiterDispatched,
    DateTime? reachedRestaurantAt,
    DateTime? pickupOtpVerifiedAt,
    DateTime? pickedUpAt,
    DateTime? reachedCustomerAt,
    DateTime? deliveryOtpVerifiedAt,
    String? proofOfDeliveryUrl,
    String? failureReason,
    String? returnStatus,
  }) {
    return RiderDelivery(
      id: id,
      status: status ?? this.status,
      orderNumber: orderNumber,
      customerName: customerName,
      phone: phone,
      deliveryAddress: deliveryAddress,
      deliveryNotes: deliveryNotes,
      deliveryFee: deliveryFee,
      deliveryDistanceKm: deliveryDistanceKm,
      pickupDistanceKm: pickupDistanceKm,
      etaMins: etaMins,
      payment: payment,
      orderTotal: orderTotal,
      expiresAt: expiresAt,
      secondsToExpiry: secondsToExpiry ?? this.secondsToExpiry,
      orderPlacedAt: orderPlacedAt,
      deliveredAt: deliveredAt ?? this.deliveredAt,
      skipReason: skipReason ?? this.skipReason,
      skippedAt: skippedAt ?? this.skippedAt,
      waiterDispatched: waiterDispatched ?? this.waiterDispatched,
      reachedRestaurantAt: reachedRestaurantAt ?? this.reachedRestaurantAt,
      pickupOtpVerifiedAt: pickupOtpVerifiedAt ?? this.pickupOtpVerifiedAt,
      pickedUpAt: pickedUpAt ?? this.pickedUpAt,
      reachedCustomerAt: reachedCustomerAt ?? this.reachedCustomerAt,
      deliveryOtpVerifiedAt: deliveryOtpVerifiedAt ?? this.deliveryOtpVerifiedAt,
      proofOfDeliveryUrl: proofOfDeliveryUrl ?? this.proofOfDeliveryUrl,
      failureReason: failureReason ?? this.failureReason,
      returnStatus: returnStatus ?? this.returnStatus,
      items: items,
      restaurant: restaurant,
    );
  }

  factory RiderDelivery.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? order = _map(json['order_id']) ?? _map(json['order']);
    final List<String> items = <String>[];
    final Object? rawItems = order?['items'];
    if (rawItems is List) {
      for (final Object? row in rawItems) {
        final Map<String, dynamic>? item = _map(row);
        if (item == null) continue;
        final String name = _str(item['name']) ?? '';
        if (name.isEmpty) continue;
        final int quantity = _int(item['quantity']) ?? 1;
        items.add('$quantity × $name');
      }
    }
    final double? distanceKm = _double(json['distance_km']);
    return RiderDelivery(
      id: _str(json['id']) ?? _str(json['_id']) ?? '',
      status: _str(json['status']) ?? 'pending',
      orderNumber: _str(order?['order_number']) ?? _str(json['order_number']),
      customerName: _str(json['customer_name']) ?? _str(order?['customer_name']),
      phone: _str(json['phone']) ?? _str(order?['phone']),
      deliveryAddress: _str(json['delivery_address']) ?? _str(order?['delivery_address']),
      deliveryNotes: _str(json['delivery_notes']) ?? _str(order?['delivery_notes']),
      deliveryFee: _num(json['delivery_fee']) ?? 0,
      deliveryDistanceKm: _double(json['delivery_distance_km']) ?? distanceKm,
      pickupDistanceKm: _double(json['pickup_distance_km']),
      etaMins: _int(json['eta_mins']) ?? _int(json['estimated_mins']),
      payment: DeliveryPayment.fromJson(
        _map(json['payment']),
        method: _str(order?['payment_method']),
        status: _str(order?['payment_status']),
        amount: _num(order?['total']),
      ),
      orderTotal: _num(order?['total']),
      expiresAt: _date(json['expires_at']),
      secondsToExpiry: _int(json['seconds_to_expiry']),
      orderPlacedAt: _date(json['order_placed_at']) ?? _date(order?['created_at']) ?? _date(json['created_at']),
      deliveredAt: _date(json['delivered_at']) ?? _date(json['paid_at']),
      skipReason: _str(json['skip_reason']),
      skippedAt: _date(json['skipped_at']),
      waiterDispatched: json['waiter_dispatched'] == true,
      reachedRestaurantAt: _date(json['reached_restaurant_at']),
      pickupOtpVerifiedAt: _date(json['pickup_otp_verified_at']),
      pickedUpAt: _date(json['picked_up_at']),
      reachedCustomerAt: _date(json['reached_customer_at']),
      deliveryOtpVerifiedAt: _date(json['delivery_otp_verified_at']),
      proofOfDeliveryUrl: _str(json['proof_of_delivery_url']),
      failureReason: _str(json['failure_reason']),
      returnStatus: _str(json['return_status']),
      items: items,
      restaurant: RestaurantInfo.fromJson(_map(json['restaurant'])),
    );
  }
}

/// `GET /api/deliveries/available` envelope: the open requests plus the
/// restaurant pickup anchor and the server clock the countdown is based on.
class AvailableFeed {
  const AvailableFeed({
    this.items = const <RiderDelivery>[],
    this.serverTime,
    this.restaurant = const RestaurantInfo(),
    this.requestTtlSeconds = 180,
  });

  final List<RiderDelivery> items;
  final DateTime? serverTime;
  final RestaurantInfo restaurant;
  final int requestTtlSeconds;

  factory AvailableFeed.fromJson(Map<String, dynamic> body) {
    final List<RiderDelivery> items = <RiderDelivery>[];
    final Object? raw = body['data'];
    if (raw is List) {
      for (final Object? row in raw) {
        final Map<String, dynamic>? json = _map(row);
        if (json != null) items.add(RiderDelivery.fromJson(json));
      }
    }
    final int? ttl = _int(body['request_ttl_seconds']);
    return AvailableFeed(
      items: items,
      serverTime: _date(body['server_time']),
      restaurant: RestaurantInfo.fromJson(_map(body['restaurant'])),
      requestTtlSeconds: ttl != null && ttl > 0 ? ttl : 180,
    );
  }
}

/// Pickup counter details (`utils/restaurant.js` on the backend).
class RestaurantInfo {
  const RestaurantInfo({
    this.name = 'Biryani Box',
    this.address = '',
    this.phone = '',
    this.lat,
    this.lng,
  });

  final String name;
  final String address;
  final String phone;
  final double? lat;
  final double? lng;

  factory RestaurantInfo.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const RestaurantInfo();
    return RestaurantInfo(
      name: _str(json['name']) ?? 'Biryani Box',
      address: _str(json['address']) ?? '',
      phone: _str(json['phone']) ?? '',
      lat: _double(json['lat']),
      lng: _double(json['lng']),
    );
  }
}

/// Payment summary computed server-side: whether the rider collects cash
/// ([isCod]) or the order is already paid ([isPrepaid]).
class DeliveryPayment {
  const DeliveryPayment({
    this.method = 'cash',
    this.status = 'pending',
    this.isCod = true,
    this.isPrepaid = false,
    this.amount = 0,
  });

  final String method;
  final String status;
  final bool isCod;
  final bool isPrepaid;
  final num amount;

  /// Short label for the request card badge: `COD` or `Prepaid`.
  String get label => isPrepaid ? 'Prepaid' : (isCod ? 'COD' : _methodLabel(method));

  factory DeliveryPayment.fromJson(
    Map<String, dynamic>? json, {
    String? method,
    String? status,
    num? amount,
  }) {
    if (json != null) {
      return DeliveryPayment(
        method: _str(json['method']) ?? 'cash',
        status: _str(json['status']) ?? 'pending',
        isCod: json['is_cod'] == true,
        isPrepaid: json['is_prepaid'] == true,
        amount: _num(json['amount']) ?? amount ?? 0,
      );
    }
    final String m = (method ?? '').trim().toLowerCase();
    final String s = (status ?? '').trim().toLowerCase();
    final bool prepaid =
        s == 'paid' || s == 'refunded' || const <String>{'online', 'razorpay', 'upi', 'prepaid', 'card'}.contains(m);
    final bool cod = !prepaid && (m == 'cash' || m == 'cod' || s == 'cod' || m.isEmpty);
    return DeliveryPayment(
      method: m.isEmpty ? 'cash' : m,
      status: s.isEmpty ? 'pending' : s,
      isCod: cod,
      isPrepaid: prepaid,
      amount: amount ?? 0,
    );
  }

  static String _methodLabel(String value) {
    final String text = value.trim();
    if (text.isEmpty) return 'Payment not set';
    return text[0].toUpperCase() + text.substring(1);
  }
}

Map<String, dynamic>? _map(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) {
    return value.map((Object? key, Object? val) => MapEntry(key.toString(), val));
  }
  return null;
}

String? _str(Object? value) {
  if (value == null) return null;
  final String text = value.toString().trim();
  return text.isEmpty ? null : text;
}

num? _num(Object? value) {
  if (value is num) return value;
  if (value is String) return num.tryParse(value);
  return null;
}

int? _int(Object? value) => _num(value)?.toInt();

double? _double(Object? value) => _num(value)?.toDouble();

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}
