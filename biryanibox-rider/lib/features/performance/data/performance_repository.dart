import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/rider_performance.dart';

/// Reads the rider's own performance metrics from `GET /api/deliveries/performance`.
class PerformanceRepository {
  PerformanceRepository({required this.dio});

  final Dio dio;

  Future<RiderPerformance> fetchPerformance() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/deliveries/performance');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return RiderPerformance.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final performanceRepositoryProvider = Provider<PerformanceRepository>((Ref ref) {
  return PerformanceRepository(dio: ref.watch(apiClientProvider));
});
