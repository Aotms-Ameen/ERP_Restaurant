/// Live payload of `GET /api/deliveries/earnings`: the rider's own earnings
/// breakdown for today/week/month/all-time, last 7 days chart data, cash
/// settlement position and completed-delivery payment history.
class EarningsSummary {
  const EarningsSummary({
    this.today = const EarningsPeriod(),
    this.week = const EarningsPeriod(),
    this.month = const EarningsPeriod(),
    this.all = const EarningsPeriod(),
    this.settlement = const EarningsSettlement(),
    this.daily = const <EarningsDay>[],
    this.paymentHistory = const <PaymentHistoryItem>[],
    this.currency = 'INR',
    this.generatedAt,
  });

  final EarningsPeriod today;
  final EarningsPeriod week;
  final EarningsPeriod month;
  final EarningsPeriod all;
  final EarningsSettlement settlement;
  final List<EarningsDay> daily;
  final List<PaymentHistoryItem> paymentHistory;
  final String currency;
  final DateTime? generatedAt;

  factory EarningsSummary.fromJson(Map<String, dynamic> json) {
    final List<EarningsDay> daily = <EarningsDay>[];
    final Object? rawDaily = json['daily'];
    if (rawDaily is List) {
      for (final Object? row in rawDaily) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) daily.add(EarningsDay.fromJson(map));
      }
    }
    final List<PaymentHistoryItem> history = <PaymentHistoryItem>[];
    final Object? rawHistory = json['payment_history'];
    if (rawHistory is List) {
      for (final Object? row in rawHistory) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) history.add(PaymentHistoryItem.fromJson(map));
      }
    }
    return EarningsSummary(
      today: EarningsPeriod.fromJson(_map(json['today'])),
      week: EarningsPeriod.fromJson(_map(json['week'])),
      month: EarningsPeriod.fromJson(_map(json['month'])),
      all: EarningsPeriod.fromJson(_map(json['all'])),
      settlement: EarningsSettlement.fromJson(_map(json['settlement'])),
      daily: daily,
      paymentHistory: history,
      currency: _str(json['currency']) ?? 'INR',
      generatedAt: _date(json['generated_at']),
    );
  }
}

/// One time bucket of completed deliveries and the money that came with them.
class EarningsPeriod {
  const EarningsPeriod({
    this.deliveries = 0,
    this.deliveryCharges = 0,
    this.incentives = 0,
    this.bonuses = 0,
    this.totalEarnings = 0,
    this.cashCollected = 0,
    this.onlinePayments = 0,
    this.distanceKm = 0,
  });

  final int deliveries;
  final num deliveryCharges;
  final num incentives;
  final num bonuses;
  final num totalEarnings;
  final num cashCollected;
  final num onlinePayments;
  final double distanceKm;

  factory EarningsPeriod.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const EarningsPeriod();
    return EarningsPeriod(
      deliveries: _int(json['deliveries']) ?? 0,
      deliveryCharges: _num(json['delivery_charges']) ?? 0,
      incentives: _num(json['incentives']) ?? 0,
      bonuses: _num(json['bonuses']) ?? 0,
      totalEarnings: _num(json['total_earnings']) ?? 0,
      cashCollected: _num(json['cash_collected']) ?? 0,
      onlinePayments: _num(json['online_payments']) ?? 0,
      distanceKm: _double(json['distance_km']) ?? 0,
    );
  }
}

/// Single bar of the last-7-days chart.
class EarningsDay {
  const EarningsDay({
    required this.date,
    this.deliveries = 0,
    this.earnings = 0,
    this.deliveryCharges = 0,
    this.incentives = 0,
    this.bonuses = 0,
    this.cashCollected = 0,
    this.onlinePayments = 0,
  });

  /// Calendar day as `YYYY-MM-DD`.
  final String date;
  final int deliveries;
  final num earnings;
  final num deliveryCharges;
  final num incentives;
  final num bonuses;
  final num cashCollected;
  final num onlinePayments;

  DateTime? get day => DateTime.tryParse(date);

  factory EarningsDay.fromJson(Map<String, dynamic> json) {
    return EarningsDay(
      date: _str(json['date']) ?? '',
      deliveries: _int(json['deliveries']) ?? 0,
      earnings: _num(json['earnings']) ?? 0,
      deliveryCharges: _num(json['delivery_charges']) ?? 0,
      incentives: _num(json['incentives']) ?? 0,
      bonuses: _num(json['bonuses']) ?? 0,
      cashCollected: _num(json['cash_collected']) ?? 0,
      onlinePayments: _num(json['online_payments']) ?? 0,
    );
  }
}

/// Cash handover position: cash collected on COD orders vs. what the rider
/// already submitted at the counter, plus the handover history rows.
class EarningsSettlement {
  const EarningsSettlement({
    this.cashCollected = 0,
    this.submittedAmount = 0,
    this.pendingAmount = 0,
    this.lastSettlementAt,
    this.history = const <SettlementEntry>[],
  });

  final num cashCollected;
  final num submittedAmount;
  final num pendingAmount;
  final DateTime? lastSettlementAt;
  final List<SettlementEntry> history;

  factory EarningsSettlement.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const EarningsSettlement();
    final List<SettlementEntry> history = <SettlementEntry>[];
    final Object? rawHistory = json['history'];
    if (rawHistory is List) {
      for (final Object? row in rawHistory) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) history.add(SettlementEntry.fromJson(map));
      }
    }
    return EarningsSettlement(
      cashCollected: _num(json['cash_collected']) ?? 0,
      submittedAmount: _num(json['submitted_amount']) ?? 0,
      pendingAmount: _num(json['pending_amount']) ?? 0,
      lastSettlementAt: _date(json['last_settlement_at']),
      history: history,
    );
  }
}

/// Live payload of `GET /api/reconciliation/summary`: unsettled COD cash
/// deliveries waiting to be handed over plus the pending handover count.
class ReconciliationSummary {
  const ReconciliationSummary({
    this.cashCollected = 0,
    this.submittedAmount = 0,
    this.pendingAmount = 0,
    this.unsettledAmount = 0,
    this.unsettledCount = 0,
    this.pendingHandovers = 0,
    this.lastHandoverAt,
    this.history = const <SettlementEntry>[],
  });

  final num cashCollected;
  final num submittedAmount;
  final num pendingAmount;
  final num unsettledAmount;
  final int unsettledCount;
  final int pendingHandovers;
  final DateTime? lastHandoverAt;
  final List<SettlementEntry> history;

  bool get hasUnsettled => unsettledAmount > 0 && unsettledCount > 0;

  factory ReconciliationSummary.fromJson(Map<String, dynamic> json) {
    int unsettledCount = 0;
    final Object? rawUnsettled = json['unsettled_deliveries'];
    if (rawUnsettled is List) unsettledCount = rawUnsettled.length;
    final List<SettlementEntry> history = <SettlementEntry>[];
    final Object? rawHistory = json['history'];
    if (rawHistory is List) {
      for (final Object? row in rawHistory) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) history.add(SettlementEntry.fromJson(map));
      }
    }
    return ReconciliationSummary(
      cashCollected: _num(json['cash_collected']) ?? 0,
      submittedAmount: _num(json['submitted_amount']) ?? 0,
      pendingAmount: _num(json['pending_amount']) ?? 0,
      unsettledAmount: _num(json['unsettled_amount']) ?? 0,
      unsettledCount: _int(json['unsettled_count']) ?? unsettledCount,
      pendingHandovers: _int(json['pending_handovers']) ?? 0,
      lastHandoverAt: _date(json['last_handover_at']),
      history: history,
    );
  }
}

/// One cash reconciliation row created when the rider hands cash over.
class SettlementEntry {
  const SettlementEntry({
    required this.id,
    this.collectedAmount = 0,
    this.submittedAmount = 0,
    this.difference = 0,
    this.verificationStatus = 'pending',
    this.notes,
    this.reconciledAt,
    this.createdAt,
  });

  final String id;
  final num collectedAmount;
  final num submittedAmount;
  final num difference;
  final String verificationStatus;
  final String? notes;
  final DateTime? reconciledAt;
  final DateTime? createdAt;

  DateTime? get occurredAt => reconciledAt ?? createdAt;

  bool get isVerified => verificationStatus == 'verified';
  bool get isMismatch => verificationStatus == 'mismatch';

  factory SettlementEntry.fromJson(Map<String, dynamic> json) {
    return SettlementEntry(
      id: _str(json['id']) ?? '',
      collectedAmount: _num(json['collected_amount']) ?? 0,
      submittedAmount: _num(json['submitted_amount']) ?? 0,
      difference: _num(json['difference']) ?? 0,
      verificationStatus: (_str(json['verification_status']) ?? 'pending').toLowerCase(),
      notes: _str(json['notes']),
      reconciledAt: _date(json['reconciled_at']),
      createdAt: _date(json['created_at']),
    );
  }
}

/// One completed delivery row in the payment history list.
class PaymentHistoryItem {
  const PaymentHistoryItem({
    required this.deliveryId,
    this.orderNumber,
    this.completedAt,
    this.paymentMethod = 'cash',
    this.paymentStatus = '',
    this.isCash = true,
    this.orderTotal = 0,
    this.deliveryFee = 0,
    this.incentive = 0,
    this.bonus = 0,
    this.totalEarning = 0,
    this.settlementStatus = 'pending',
  });

  final String deliveryId;
  final String? orderNumber;
  final DateTime? completedAt;
  final String paymentMethod;
  final String paymentStatus;
  final bool isCash;
  final num orderTotal;
  final num deliveryFee;
  final num incentive;
  final num bonus;
  final num totalEarning;

  /// `online`, `settled`, `pending` or `mismatch`.
  final String settlementStatus;

  factory PaymentHistoryItem.fromJson(Map<String, dynamic> json) {
    final String method = (_str(json['payment_method']) ?? 'cash').toLowerCase();
    return PaymentHistoryItem(
      deliveryId: _str(json['delivery_id']) ?? _str(json['id']) ?? '',
      orderNumber: _str(json['order_number']),
      completedAt: _date(json['completed_at']) ?? _date(json['delivered_at']) ?? _date(json['paid_at']),
      paymentMethod: method,
      paymentStatus: (_str(json['payment_status']) ?? '').toLowerCase(),
      isCash: json['is_cash'] == true,
      orderTotal: _num(json['order_total']) ?? 0,
      deliveryFee: _num(json['delivery_fee']) ?? 0,
      incentive: _num(json['incentive']) ?? 0,
      bonus: _num(json['bonus']) ?? 0,
      totalEarning: _num(json['total_earning']) ?? 0,
      settlementStatus: (_str(json['settlement_status']) ?? 'pending').toLowerCase(),
    );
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
