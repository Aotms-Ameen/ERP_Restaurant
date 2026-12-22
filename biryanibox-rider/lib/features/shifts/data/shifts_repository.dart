import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/rider_shift.dart';

/// Rider shift API: working-hours summary, check-in/out and break control.
class ShiftsRepository {
  ShiftsRepository({required this.dio});

  final Dio dio;

  Future<ShiftSummary> fetchSummary() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/shifts/summary');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return ShiftSummary.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<void> startShift() => _post('/shifts/checkin');

  Future<void> endShift() => _post('/shifts/checkout');

  Future<void> startBreak() => _post('/shifts/break/start');

  Future<void> endBreak() => _post('/shifts/break/end');

  Future<void> _post(String path) async {
    try {
      await dio.post<dynamic>(path);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final shiftsRepositoryProvider = Provider<ShiftsRepository>((Ref ref) {
  return ShiftsRepository(dio: ref.watch(apiClientProvider));
});
