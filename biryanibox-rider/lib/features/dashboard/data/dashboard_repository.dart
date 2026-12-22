import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/dashboard_summary.dart';

/// Reads the rider home payload and toggles availability.
class DashboardRepository {
  DashboardRepository({required this.dio});

  final Dio dio;

  Future<DashboardSummary> fetchSummary() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/deliveries/dashboard-summary');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return DashboardSummary.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Persists the online/offline switch and returns the stored `is_online`.
  Future<bool> setAvailability({required bool isOnline}) async {
    try {
      final Response<dynamic> res = await dio.patch<dynamic>(
        '/riders/availability',
        data: <String, dynamic>{'is_online': isOnline},
      );
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return data['is_online'] == true;
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final dashboardRepositoryProvider = Provider<DashboardRepository>((Ref ref) {
  return DashboardRepository(dio: ref.watch(apiClientProvider));
});
