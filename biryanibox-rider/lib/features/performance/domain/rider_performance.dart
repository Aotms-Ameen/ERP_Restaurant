/// Live payload of `GET /api/deliveries/performance`: completed/failed
/// deliveries, average delivery time, request acceptance, customer rating and
/// 30-day shift attendance for the signed-in rider.
class PerformanceBucket {
  const PerformanceBucket({
    this.completed = 0,
    this.failed = 0,
    this.averageDeliveryTimeMins = 0,
  });

  final int completed;
  final int failed;
  final double averageDeliveryTimeMins;

  factory PerformanceBucket.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const PerformanceBucket();
    return PerformanceBucket(
      completed: _int(json['completed']) ?? 0,
      failed: _int(json['failed']) ?? 0,
      averageDeliveryTimeMins: _double(json['average_delivery_time_mins']) ?? 0,
    );
  }
}

class PerformanceAttendance {
  const PerformanceAttendance({
    this.shiftsLast30Days = 0,
    this.daysWorkedLast30Days = 0,
    this.workingMinutesLast30Days = 0,
    this.breakMinutesLast30Days = 0,
    this.attendanceRate = 0,
  });

  final int shiftsLast30Days;
  final int daysWorkedLast30Days;
  final int workingMinutesLast30Days;
  final int breakMinutesLast30Days;
  final double attendanceRate;

  factory PerformanceAttendance.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const PerformanceAttendance();
    return PerformanceAttendance(
      shiftsLast30Days: _int(json['shifts_last_30_days']) ?? 0,
      daysWorkedLast30Days: _int(json['days_worked_last_30_days']) ?? 0,
      workingMinutesLast30Days: _int(json['working_minutes_last_30_days']) ?? 0,
      breakMinutesLast30Days: _int(json['break_minutes_last_30_days']) ?? 0,
      attendanceRate: _double(json['attendance_rate']) ?? 0,
    );
  }
}

class RiderPerformance {
  const RiderPerformance({
    this.today = const PerformanceBucket(),
    this.week = const PerformanceBucket(),
    this.month = const PerformanceBucket(),
    this.all = const PerformanceBucket(),
    this.acceptedRequests = 0,
    this.rejectedRequests = 0,
    this.acceptanceRate = 0,
    this.completedDeliveries = 0,
    this.failedDeliveries = 0,
    this.averageDeliveryTimeMins = 0,
    this.customerRating,
    this.attendance = const PerformanceAttendance(),
    this.generatedAt,
  });

  final PerformanceBucket today;
  final PerformanceBucket week;
  final PerformanceBucket month;
  final PerformanceBucket all;
  final int acceptedRequests;
  final int rejectedRequests;
  final double acceptanceRate;
  final int completedDeliveries;
  final int failedDeliveries;
  final double averageDeliveryTimeMins;
  final double? customerRating;
  final PerformanceAttendance attendance;
  final DateTime? generatedAt;

  factory RiderPerformance.fromJson(Map<String, dynamic> json) {
    return RiderPerformance(
      today: PerformanceBucket.fromJson(_map(json['today'])),
      week: PerformanceBucket.fromJson(_map(json['week'])),
      month: PerformanceBucket.fromJson(_map(json['month'])),
      all: PerformanceBucket.fromJson(_map(json['all'])),
      acceptedRequests: _int(json['accepted_requests']) ?? 0,
      rejectedRequests: _int(json['rejected_requests']) ?? 0,
      acceptanceRate: _double(json['acceptance_rate']) ?? 0,
      completedDeliveries: _int(json['completed_deliveries']) ?? 0,
      failedDeliveries: _int(json['failed_deliveries']) ?? 0,
      averageDeliveryTimeMins: _double(json['average_delivery_time_mins']) ?? 0,
      customerRating: _double(json['customer_rating']),
      attendance: PerformanceAttendance.fromJson(_map(json['attendance'])),
      generatedAt: _date(json['generated_at']),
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

num? _num(Object? value) {
  if (value is num) return value;
  if (value is String) return num.tryParse(value.trim());
  return null;
}

int? _int(Object? value) => _num(value)?.round();

double? _double(Object? value) => _num(value)?.toDouble();

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}
