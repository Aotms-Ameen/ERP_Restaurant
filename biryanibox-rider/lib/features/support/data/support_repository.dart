import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/support_models.dart';

/// Rider support API: overview (manager + FAQ + tickets + active SOS),
/// ticket creation and emergency SOS.
class SupportRepository {
  SupportRepository({required this.dio});

  final Dio dio;

  Future<SupportOverview> fetchOverview() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/support/overview');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return SupportOverview.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<SupportTicket> createTicket({
    required String category,
    required String subject,
    required String description,
    String? deliveryId,
  }) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/support/tickets',
        data: <String, dynamic>{
          'category': category,
          'subject': subject,
          'description': description,
          if (deliveryId != null && deliveryId.isNotEmpty) 'delivery_id': deliveryId,
        },
      );
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return SupportTicket.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<SosResult> triggerSos({
    double? lat,
    double? lng,
    String? address,
    String? message,
    String? deliveryId,
  }) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/support/sos',
        data: <String, dynamic>{
          'lat': ?lat,
          'lng': ?lng,
          if (address != null && address.isNotEmpty) 'address': address,
          if (message != null && message.isNotEmpty) 'message': message,
          if (deliveryId != null && deliveryId.isNotEmpty) 'delivery_id': deliveryId,
        },
      );
      final Map<String, dynamic>? body = asJsonMap(res.data);
      final Map<String, dynamic>? data = asJsonMap(body?['data']);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      final String? serverMessage = body?['message']?.toString().trim();
      return SosResult(
        alert: SosAlert.fromJson(data),
        message: (serverMessage == null || serverMessage.isEmpty)
            ? 'SOS alert sent. Managers and the counter have been notified with your location.'
            : serverMessage,
        alreadyActive: body?['already_active'] == true,
      );
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final supportRepositoryProvider = Provider<SupportRepository>((Ref ref) {
  return SupportRepository(dio: ref.watch(apiClientProvider));
});
