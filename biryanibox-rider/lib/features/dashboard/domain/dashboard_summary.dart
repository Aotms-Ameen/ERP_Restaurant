/// Live payload of `GET /api/deliveries/dashboard-summary`: everything the
/// Home tab renders in a single call.
class DashboardSummary {
  const DashboardSummary({
    required this.rider,
    this.activeDelivery,
    this.availableCount = 0,
    this.unreadNotifications = 0,
    this.today = const EarningBucket(),
    this.week = const EarningBucket(),
    this.month = const EarningBucket(),
    this.totals = const DashboardTotals(),
    this.serverTime,
  });

  final DashboardRider rider;
  final ActiveDelivery? activeDelivery;
  final int availableCount;
  final int unreadNotifications;
  final EarningBucket today;
  final EarningBucket week;
  final EarningBucket month;
  final DashboardTotals totals;
  final DateTime? serverTime;

  DashboardSummary copyWith({DashboardRider? rider, int? unreadNotifications}) {
    return DashboardSummary(
      rider: rider ?? this.rider,
      activeDelivery: activeDelivery,
      availableCount: availableCount,
      unreadNotifications: unreadNotifications ?? this.unreadNotifications,
      today: today,
      week: week,
      month: month,
      totals: totals,
      serverTime: serverTime,
    );
  }

  factory DashboardSummary.fromJson(Map<String, dynamic> json) {
    return DashboardSummary(
      rider: DashboardRider.fromJson(_map(json['rider']) ?? const <String, dynamic>{}),
      activeDelivery: _map(json['active_delivery']) == null
          ? null
          : ActiveDelivery.fromJson(_map(json['active_delivery'])!),
      availableCount: _int(json['available_count']) ?? 0,
      unreadNotifications: _int(json['unread_notifications']) ?? 0,
      today: EarningBucket.fromJson(_map(json['today'])),
      week: EarningBucket.fromJson(_map(json['week'])),
      month: EarningBucket.fromJson(_map(json['month'])),
      totals: DashboardTotals.fromJson(_map(json['totals'])),
      serverTime: _date(json['server_time']),
    );
  }
}

class DashboardRider {
  const DashboardRider({
    required this.id,
    required this.name,
    this.email,
    this.phone,
    this.avatarUrl,
    this.vehicleType,
    this.driverRating,
    this.deliveryCount = 0,
    this.isOnline = false,
    this.profileStatus = 'pending',
    this.totalDistanceKm = 0,
  });

  final String id;
  final String name;
  final String? email;
  final String? phone;
  final String? avatarUrl;
  final String? vehicleType;
  final double? driverRating;
  final int deliveryCount;
  final bool isOnline;
  final String profileStatus;
  final double totalDistanceKm;

  DashboardRider copyWith({bool? isOnline}) {
    return DashboardRider(
      id: id,
      name: name,
      email: email,
      phone: phone,
      avatarUrl: avatarUrl,
      vehicleType: vehicleType,
      driverRating: driverRating,
      deliveryCount: deliveryCount,
      isOnline: isOnline ?? this.isOnline,
      profileStatus: profileStatus,
      totalDistanceKm: totalDistanceKm,
    );
  }

  factory DashboardRider.fromJson(Map<String, dynamic> json) {
    return DashboardRider(
      id: _str(json['id']) ?? '',
      name: _str(json['name']) ?? 'Rider',
      email: _str(json['email']),
      phone: _str(json['phone']),
      avatarUrl: _str(json['avatar_url']),
      vehicleType: _str(json['vehicle_type']),
      driverRating: _double(json['driver_rating']),
      deliveryCount: _int(json['delivery_count']) ?? 0,
      isOnline: json['is_online'] == true,
      profileStatus: _str(json['profile_status']) ?? 'pending',
      totalDistanceKm: _double(json['total_distance_km']) ?? 0,
    );
  }
}

/// Deliveries, earnings and distance for one time bucket.
class EarningBucket {
  const EarningBucket({this.deliveries = 0, this.earnings = 0, this.distanceKm = 0});

  final int deliveries;
  final num earnings;
  final double distanceKm;

  factory EarningBucket.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const EarningBucket();
    return EarningBucket(
      deliveries: _int(json['deliveries']) ?? 0,
      earnings: _num(json['earnings']) ?? 0,
      distanceKm: _double(json['distance_km']) ?? 0,
    );
  }
}

class DashboardTotals {
  const DashboardTotals({this.deliveries = 0, this.earnings = 0, this.distanceKm = 0, this.skipped = 0});

  final int deliveries;
  final num earnings;
  final double distanceKm;
  final int skipped;

  factory DashboardTotals.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const DashboardTotals();
    return DashboardTotals(
      deliveries: _int(json['deliveries']) ?? 0,
      earnings: _num(json['earnings']) ?? 0,
      distanceKm: _double(json['distance_km']) ?? 0,
      skipped: _int(json['skipped']) ?? 0,
    );
  }
}

/// The single delivery the rider is currently working on, with its order card.
class ActiveDelivery {
  const ActiveDelivery({
    required this.id,
    required this.status,
    this.orderNumber,
    this.customerName,
    this.phone,
    this.deliveryAddress,
    this.deliveryNotes,
    this.deliveryFee = 0,
    this.distanceKm,
    this.estimatedMins,
    this.orderTotal,
    this.paymentMethod,
    this.items = const <String>[],
  });

  final String id;
  final String status;
  final String? orderNumber;
  final String? customerName;
  final String? phone;
  final String? deliveryAddress;
  final String? deliveryNotes;
  final num deliveryFee;
  final double? distanceKm;
  final int? estimatedMins;
  final num? orderTotal;
  final String? paymentMethod;
  final List<String> items;

  factory ActiveDelivery.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? order = _map(json['order']);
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
    return ActiveDelivery(
      id: _str(json['id']) ?? '',
      status: _str(json['status']) ?? 'assigned',
      orderNumber: _str(order?['order_number']),
      customerName: _str(json['customer_name']),
      phone: _str(json['phone']),
      deliveryAddress: _str(json['delivery_address']) ?? _str(order?['delivery_address']),
      deliveryNotes: _str(json['delivery_notes']) ?? _str(order?['delivery_notes']),
      deliveryFee: _num(json['delivery_fee']) ?? 0,
      distanceKm: _double(json['distance_km']),
      estimatedMins: _int(json['estimated_mins']),
      orderTotal: _num(order?['total']),
      paymentMethod: _str(order?['payment_method']),
      items: items,
    );
  }
}

/// "Prepaid" / "Cash on delivery" label for the active-delivery card.
String paymentMethodLabel(String? method) {
  final String value = (method ?? '').trim().toLowerCase();
  if (value.isEmpty) return 'Payment not set';
  if (value == 'cod' || value == 'cash') return 'Cash on delivery';
  if (value == 'online' || value == 'razorpay' || value == 'upi' || value == 'prepaid') return 'Prepaid';
  return value[0].toUpperCase() + value.substring(1);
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

int? _int(Object? value) {
  final num? parsed = _num(value);
  return parsed?.toInt();
}

double? _double(Object? value) {
  final num? parsed = _num(value);
  return parsed?.toDouble();
}

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}
