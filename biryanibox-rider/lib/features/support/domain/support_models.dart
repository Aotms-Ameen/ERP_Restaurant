/// Category for a rider support ticket. Codes match the backend
/// (`routes/support.js`) so they can be sent back verbatim.
enum SupportCategory {
  deliveryIssue('delivery_issue', 'Delivery issue', 'Problem with a delivery or parcel'),
  restaurantIssue('restaurant_issue', 'Restaurant issue', 'Pickup, packing or counter problem'),
  payment('payment', 'Payment', 'COD, payout or settlement issue'),
  account('account', 'Account', 'Profile, approval or documents'),
  app('app', 'App problem', 'Crash, sign-in or notification issue'),
  other('other', 'Other', 'Anything else');

  const SupportCategory(this.code, this.label, this.hint);

  final String code;
  final String label;
  final String hint;

  static SupportCategory fromCode(String? code) {
    final String value = (code ?? '').trim().toLowerCase();
    for (final SupportCategory category in values) {
      if (category.code == value) return category;
    }
    return SupportCategory.other;
  }
}

class SupportFaqItem {
  const SupportFaqItem({
    required this.id,
    required this.question,
    required this.answer,
    this.category = 'general',
  });

  final String id;
  final String category;
  final String question;
  final String answer;

  factory SupportFaqItem.fromJson(Map<String, dynamic> json) {
    return SupportFaqItem(
      id: _str(json['id']) ?? '',
      category: _str(json['category']) ?? 'general',
      question: _str(json['question']) ?? '',
      answer: _str(json['answer']) ?? '',
    );
  }
}

/// Manager/owner the rider can call for help.
class ManagerContact {
  const ManagerContact({
    required this.id,
    required this.name,
    this.role = 'manager',
    this.phone,
  });

  final String id;
  final String name;
  final String role;
  final String? phone;

  String get roleLabel {
    switch (role.trim().toLowerCase()) {
      case 'owner':
        return 'Restaurant owner';
      case 'manager':
        return 'Restaurant manager';
      default:
        return role.trim().isEmpty ? 'Manager' : role[0].toUpperCase() + role.substring(1);
    }
  }

  factory ManagerContact.fromJson(Map<String, dynamic> json) {
    final String role = (_str(json['role']) ?? 'manager').toLowerCase();
    return ManagerContact(
      id: _str(json['id']) ?? '',
      name: _str(json['name']) ?? (role == 'owner' ? 'Restaurant owner' : 'Restaurant manager'),
      role: role,
      phone: _str(json['phone']),
    );
  }
}

/// A support ticket the rider opened; managers can reply and change status.
class SupportTicket {
  const SupportTicket({
    required this.id,
    required this.category,
    required this.subject,
    required this.description,
    this.priority = 'normal',
    this.status = 'open',
    this.reply,
    this.repliedAt,
    this.resolvedAt,
    this.deliveryId,
    this.orderNumber,
    this.createdAt,
    this.updatedAt,
  });

  final String id;
  final String category;
  final String subject;
  final String description;
  final String priority;
  final String status;
  final String? reply;
  final DateTime? repliedAt;
  final DateTime? resolvedAt;
  final String? deliveryId;
  final String? orderNumber;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  SupportCategory get categoryType => SupportCategory.fromCode(category);

  bool get isOpen => status == 'open' || status == 'in_review';

  String get statusLabel {
    switch (status.trim().toLowerCase()) {
      case 'open':
        return 'Open';
      case 'in_review':
        return 'In review';
      case 'resolved':
        return 'Resolved';
      case 'closed':
        return 'Closed';
      default:
        final String value = status.trim();
        if (value.isEmpty) return 'Open';
        return value[0].toUpperCase() + value.substring(1).replaceAll('_', ' ');
    }
  }

  factory SupportTicket.fromJson(Map<String, dynamic> json) {
    return SupportTicket(
      id: _str(json['id']) ?? '',
      category: _str(json['category']) ?? 'other',
      subject: _str(json['subject']) ?? '',
      description: _str(json['description']) ?? '',
      priority: (_str(json['priority']) ?? 'normal').toLowerCase(),
      status: (_str(json['status']) ?? 'open').toLowerCase(),
      reply: _str(json['reply']),
      repliedAt: _date(json['replied_at']),
      resolvedAt: _date(json['resolved_at']),
      deliveryId: _str(json['delivery_id']),
      orderNumber: _str(json['order_number']),
      createdAt: _date(json['created_at']),
      updatedAt: _date(json['updated_at']),
    );
  }
}

/// Emergency SOS alert raised by the rider and triaged by managers.
class SosAlert {
  const SosAlert({
    required this.id,
    this.status = 'open',
    this.address,
    this.lat,
    this.lng,
    this.message,
    this.createdAt,
    this.acknowledgedAt,
    this.resolvedAt,
    this.resolutionNote,
  });

  final String id;
  final String status;
  final String? address;
  final double? lat;
  final double? lng;
  final String? message;
  final DateTime? createdAt;
  final DateTime? acknowledgedAt;
  final DateTime? resolvedAt;
  final String? resolutionNote;

  bool get isActive => status == 'open' || status == 'acknowledged';
  bool get isAcknowledged => status == 'acknowledged';

  String get statusLabel {
    switch (status.trim().toLowerCase()) {
      case 'open':
        return 'Active';
      case 'acknowledged':
        return 'Acknowledged';
      case 'resolved':
        return 'Resolved';
      case 'false_alarm':
        return 'Closed';
      default:
        return status;
    }
  }

  factory SosAlert.fromJson(Map<String, dynamic> json) {
    return SosAlert(
      id: _str(json['id']) ?? '',
      status: (_str(json['status']) ?? 'open').toLowerCase(),
      address: _str(json['address']),
      lat: _double(json['lat']),
      lng: _double(json['lng']),
      message: _str(json['message']),
      createdAt: _date(json['created_at']),
      acknowledgedAt: _date(json['acknowledged_at']),
      resolvedAt: _date(json['resolved_at']),
      resolutionNote: _str(json['resolution_note']),
    );
  }
}

/// Result of `POST /api/support/sos`: the alert row plus the server message
/// and whether an already-active alert was returned instead of a new one.
class SosResult {
  const SosResult({
    required this.alert,
    required this.message,
    this.alreadyActive = false,
  });

  final SosAlert alert;
  final String message;
  final bool alreadyActive;
}

/// Payload of `GET /api/support/overview`: everything the Help & support
/// screen needs in one call.
class SupportOverview {
  const SupportOverview({
    this.manager,
    this.restaurantPhone,
    this.faq = const <SupportFaqItem>[],
    this.tickets = const <SupportTicket>[],
    this.activeSos,
    this.openTickets = 0,
  });

  final ManagerContact? manager;
  final String? restaurantPhone;
  final List<SupportFaqItem> faq;
  final List<SupportTicket> tickets;
  final SosAlert? activeSos;
  final int openTickets;

  SupportOverview copyWith({
    List<SupportTicket>? tickets,
    SosAlert? activeSos,
    int? openTickets,
  }) {
    return SupportOverview(
      manager: manager,
      restaurantPhone: restaurantPhone,
      faq: faq,
      tickets: tickets ?? this.tickets,
      activeSos: activeSos ?? this.activeSos,
      openTickets: openTickets ?? this.openTickets,
    );
  }

  factory SupportOverview.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? managerMap = _map(json['manager']);
    final List<SupportFaqItem> faq = <SupportFaqItem>[];
    final Object? rawFaq = json['faq'];
    if (rawFaq is List) {
      for (final Object? row in rawFaq) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) faq.add(SupportFaqItem.fromJson(map));
      }
    }
    final List<SupportTicket> tickets = <SupportTicket>[];
    final Object? rawTickets = json['tickets'];
    if (rawTickets is List) {
      for (final Object? row in rawTickets) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) tickets.add(SupportTicket.fromJson(map));
      }
    }
    final Map<String, dynamic>? activeSosMap = _map(json['active_sos']);
    return SupportOverview(
      manager: managerMap == null ? null : ManagerContact.fromJson(managerMap),
      restaurantPhone: _str(json['restaurant_phone']),
      faq: faq.isEmpty ? defaultSupportFaq : faq,
      tickets: tickets,
      activeSos: activeSosMap == null ? null : SosAlert.fromJson(activeSosMap),
      openTickets: _int(json['open_tickets']) ?? 0,
    );
  }
}

/// Fallback FAQ shown when the server list is empty.
const List<SupportFaqItem> defaultSupportFaq = <SupportFaqItem>[
  SupportFaqItem(
    id: 'request-expired',
    category: 'deliveries',
    question: 'Why did a delivery request disappear from my list?',
    answer:
        'New delivery orders are offered to riders from the moment they are placed and stay listed until a rider accepts or the order is cancelled. Once you accept one it stays reserved for you while the kitchen prepares it and the counter dispatches it for pickup. Keep the app online to see new requests.',
  ),
  SupportFaqItem(
    id: 'pickup-otp',
    category: 'pickup',
    question: 'Where do I get the pickup OTP?',
    answer:
        'Counter staff see the pickup OTP on their screen once the parcel is packed. Ask them for the 4-digit code and enter it on the pickup screen. The plain code never appears in the rider app.',
  ),
  SupportFaqItem(
    id: 'delivery-otp',
    category: 'delivery',
    question: 'The customer did not receive the delivery OTP.',
    answer:
        'The 4-digit delivery OTP is sent to the customer on WhatsApp when you tap "Mark reached customer". If they cannot find it, tap "Resend OTP" on the delivery screen. There is a short cooldown between resends.',
  ),
  SupportFaqItem(
    id: 'failed-delivery',
    category: 'delivery',
    question: 'What do I do if the delivery fails?',
    answer:
        'Pick a reason on the delivery screen and submit it. If you already collected the parcel, take it back to the restaurant and tap "Mark returned to restaurant" so managers can reconcile the order.',
  ),
  SupportFaqItem(
    id: 'earnings',
    category: 'earnings',
    question: 'How are my earnings calculated?',
    answer:
        'Each completed delivery earns its delivery charge plus any incentive or bonus added by the restaurant. Today, weekly and monthly totals appear on the Earnings tab along with the cash and online payment split.',
  ),
  SupportFaqItem(
    id: 'cash-settlement',
    category: 'earnings',
    question: 'Why is cash shown as pending settlement?',
    answer:
        'Cash collected on COD orders must be handed over to the counter or manager at the end of your shift. Until that handover is recorded, the amount stays in Pending Settlements.',
  ),
  SupportFaqItem(
    id: 'sos',
    category: 'safety',
    question: 'When should I use Emergency SOS?',
    answer:
        'Use SOS only if you are in danger or face an emergency during a delivery. It shares your location and active trip with managers and the counter. Misuse can pause your account, so never tap it by mistake.',
  ),
];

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
