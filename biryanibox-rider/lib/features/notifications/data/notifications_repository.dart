import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/rider_notification.dart';

/// Notification history, read state and the push device-token registration.
class NotificationsRepository {
  NotificationsRepository({required this.dio});

  final Dio dio;

  Future<NotificationFeed> fetchAll() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/notifications');
      final Map<String, dynamic>? body = asJsonMap(res.data);
      if (body == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return NotificationFeed.fromJson(body);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<void> markRead(String id) async {
    try {
      await dio.patch<dynamic>('/notifications/$id/read');
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<void> markAllRead() async {
    try {
      await dio.patch<dynamic>('/notifications/read-all');
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<void> deleteOne(String id) async {
    try {
      await dio.delete<dynamic>('/notifications/$id');
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Registers this phone's FCM token with `POST /api/users/me/device-token`.
  Future<void> registerDeviceToken({required String token, String platform = 'android'}) async {
    try {
      await dio.post<dynamic>(
        '/users/me/device-token',
        data: <String, dynamic>{'token': token, 'platform': platform},
      );
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Detaches this phone on sign-out. The signed-in JWT must still be set.
  Future<void> unregisterDeviceToken(String token) async {
    try {
      await dio.delete<dynamic>(
        '/users/me/device-token',
        data: <String, dynamic>{'token': token},
      );
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final notificationsRepositoryProvider = Provider<NotificationsRepository>((Ref ref) {
  return NotificationsRepository(dio: ref.watch(apiClientProvider));
});
