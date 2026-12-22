/// Live payload of `GET /api/shifts/summary`: active shift with live break
/// state, today/week/month/all working-hour buckets and recent shift history.
class RiderShift {
  const RiderShift({
    required this.id,
    this.date,
    this.role,
    this.status = 'active',
    this.onBreak = false,
    this.checkIn,
    this.checkOut,
    this.notes,
    this.durationMinutes = 0,
    this.breakMinutes = 0,
    this.workingMinutes = 0,
    this.createdAt,
  });

  final String id;
  final String? date;
  final String? role;
  final String status;
  final bool onBreak;
  final DateTime? checkIn;
  final DateTime? checkOut;
  final String? notes;
  final int durationMinutes;
  final int breakMinutes;
  final int workingMinutes;
  final DateTime? createdAt;

  bool get isActive => status == 'active';

  factory RiderShift.fromJson(Map<String, dynamic> json) {
    return RiderShift(
      id: _str(json['id']) ?? _str(json['_id']) ?? '',
      date: _str(json['date']),
      role: _str(json['role']),
      status: (_str(json['status']) ?? 'active').toLowerCase(),
      onBreak: json['on_break'] == true,
      checkIn: _date(json['check_in']),
      checkOut: _date(json['check_out']),
      notes: _str(json['notes']),
      durationMinutes: _int(json['duration_minutes']) ?? 0,
      breakMinutes: _int(json['break_minutes']) ?? 0,
      workingMinutes: _int(json['working_minutes']) ?? 0,
      createdAt: _date(json['created_at']),
    );
  }
}

/// One time bucket of recorded shifts (working minutes exclude breaks).
class ShiftTotals {
  const ShiftTotals({
    this.shifts = 0,
    this.workingMinutes = 0,
    this.breakMinutes = 0,
    this.totalMinutes = 0,
  });

  final int shifts;
  final int workingMinutes;
  final int breakMinutes;
  final int totalMinutes;

  factory ShiftTotals.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ShiftTotals();
    return ShiftTotals(
      shifts: _int(json['shifts']) ?? 0,
      workingMinutes: _int(json['working_minutes']) ?? 0,
      breakMinutes: _int(json['break_minutes']) ?? 0,
      totalMinutes: _int(json['total_minutes']) ?? 0,
    );
  }
}

class ShiftSummary {
  const ShiftSummary({
    this.isCheckedIn = false,
    this.active,
    this.today = const ShiftTotals(),
    this.week = const ShiftTotals(),
    this.month = const ShiftTotals(),
    this.all = const ShiftTotals(),
    this.history = const <RiderShift>[],
  });

  final bool isCheckedIn;
  final RiderShift? active;
  final ShiftTotals today;
  final ShiftTotals week;
  final ShiftTotals month;
  final ShiftTotals all;
  final List<RiderShift> history;

  factory ShiftSummary.fromJson(Map<String, dynamic> json) {
    final Map<String, dynamic>? rawSummary = _map(json['summary']);
    final List<RiderShift> history = <RiderShift>[];
    final Object? rawHistory = json['history'];
    if (rawHistory is List) {
      for (final Object? row in rawHistory) {
        final Map<String, dynamic>? map = _map(row);
        if (map != null) history.add(RiderShift.fromJson(map));
      }
    }
    final Map<String, dynamic>? activeMap = _map(json['active']);
    return ShiftSummary(
      isCheckedIn: json['is_checked_in'] == true,
      active: activeMap == null ? null : RiderShift.fromJson(activeMap),
      today: ShiftTotals.fromJson(_map(rawSummary?['today'])),
      week: ShiftTotals.fromJson(_map(rawSummary?['week'])),
      month: ShiftTotals.fromJson(_map(rawSummary?['month'])),
      all: ShiftTotals.fromJson(_map(rawSummary?['all'])),
      history: history,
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

int? _int(Object? value) {
  if (value is int) return value;
  if (value is num) return value.round();
  if (value is String) return num.tryParse(value.trim())?.round();
  return null;
}

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}
