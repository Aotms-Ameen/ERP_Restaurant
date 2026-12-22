/// One row of `GET /api/notifications`, plus the unread counter that ships in
/// the same response.
class RiderNotification {
  const RiderNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.message,
    this.isRead = false,
    this.createdAt,
  });

  final String id;
  final String type;
  final String title;
  final String message;
  final bool isRead;
  final DateTime? createdAt;

  RiderNotification copyWith({bool? isRead}) {
    return RiderNotification(
      id: id,
      type: type,
      title: title,
      message: message,
      isRead: isRead ?? this.isRead,
      createdAt: createdAt,
    );
  }

  factory RiderNotification.fromJson(Map<String, dynamic> json) {
    return RiderNotification(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      type: (json['type'] ?? 'info').toString(),
      title: (json['title'] ?? '').toString(),
      message: (json['message'] ?? '').toString(),
      isRead: json['is_read'] == true,
      createdAt: DateTime.tryParse((json['created_at'] ?? '').toString()),
    );
  }
}

class NotificationFeed {
  const NotificationFeed({required this.items, required this.unreadCount});

  final List<RiderNotification> items;
  final int unreadCount;

  /// Reads the whole `{ success, data, unreadCount }` envelope.
  factory NotificationFeed.fromJson(Map<String, dynamic> body) {
    final List<RiderNotification> items = <RiderNotification>[];
    final Object? raw = body['data'];
    if (raw is List) {
      for (final Object? row in raw) {
        if (row is Map) {
          items.add(RiderNotification.fromJson(
            row.map((Object? key, Object? value) => MapEntry(key.toString(), value)),
          ));
        }
      }
    }
    final Object? rawCount = body['unreadCount'];
    final int unread = rawCount is num
        ? rawCount.toInt()
        : items.where((RiderNotification n) => !n.isRead).length;
    return NotificationFeed(items: items, unreadCount: unreadCountOf(unread, items));
  }

  /// Never trust a count below the number of unread rows actually present.
  static int unreadCountOf(int reported, List<RiderNotification> items) {
    final int fromRows = items.where((RiderNotification n) => !n.isRead).length;
    return reported > fromRows ? reported : fromRows;
  }
}
