import 'package:intl/intl.dart';
import '../constants/app_constants.dart';

/// Rupees with Indian digit grouping: whole amounts drop the paise
/// (`₹1,240`), fractional ones keep two decimals (`₹40.50`).
String formatCurrency(num amount) {
  final bool whole = amount == amount.roundToDouble();
  return NumberFormat.currency(
    locale: 'en_IN',
    symbol: AppConstants.currencySymbol,
    decimalDigits: whole ? 0 : 2,
  ).format(amount);
}

/// Distances keep one decimal only when there is one (`42 km`, `4.5 km`).
String formatDistance(num km) {
  final double value = km.toDouble();
  final bool whole = value == value.roundToDouble();
  return '${whole ? value.toStringAsFixed(0) : value.toStringAsFixed(1)} km';
}

/// Compact timestamp for notification lists: "Just now", "5 min ago",
/// "2 hr ago", "Yesterday", "3 days ago", then "21 Dec".
String timeAgo(DateTime when, {DateTime? now}) {
  final DateTime local = when.toLocal();
  final DateTime reference = (now ?? DateTime.now()).toLocal();
  final Duration diff = reference.difference(local);
  if (diff.isNegative || diff.inMinutes < 1) return 'Just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
  if (diff.inHours < 24) return '${diff.inHours} hr ago';
  if (diff.inDays == 1) return 'Yesterday';
  if (diff.inDays < 7) return '${diff.inDays} days ago';
  return DateFormat('d MMM').format(local);
}

/// "Good morning" before noon, "Good afternoon" until 5 pm, else evening.
String greetingForHour(int hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/// Short date + time used on detail rows ("21 Dec, 4:05 PM").
String formatDateTime(DateTime when) => DateFormat('d MMM, h:mm a').format(when.toLocal());

/// Time of day used on order cards ("4:05 PM").
String formatClockTime(DateTime when) => DateFormat('h:mm a').format(when.toLocal());

/// Countdown clock for delivery request timers: `03:00`, `00:42`.
String formatCountdown(int seconds) {
  final int safe = seconds < 0 ? 0 : seconds;
  final int minutes = safe ~/ 60;
  final int secs = safe % 60;
  return '${minutes.toString().padLeft(2, '0')}:${secs.toString().padLeft(2, '0')}';
}

/// Compact durations for shifts and performance: `45m`, `2h`, `1h 30m`.
String formatDurationMinutes(int minutes) {
  final int safe = minutes < 0 ? 0 : minutes;
  final int hours = safe ~/ 60;
  final int mins = safe % 60;
  if (hours == 0) return '${mins}m';
  if (mins == 0) return '${hours}h';
  return '${hours}h ${mins}m';
}
