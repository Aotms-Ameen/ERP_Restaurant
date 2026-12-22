import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/rider_earnings.dart';

/// Reads the rider's own earnings dashboard from `GET /api/deliveries/earnings`
/// and the unsettled cash position from `GET /api/reconciliation/summary`.
class EarningsRepository {
  EarningsRepository({required this.dio});

  final Dio dio;

  Future<EarningsSummary> fetchEarnings() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/deliveries/earnings');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return EarningsSummary.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<ReconciliationSummary> fetchReconciliation() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/reconciliation/summary');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return ReconciliationSummary.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  Future<SettlementEntry> submitHandover({required num submittedAmount, String? notes}) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/reconciliation',
        data: <String, dynamic>{
          'submitted_amount': submittedAmount,
          'notes': ?notes,
        },
      );
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return SettlementEntry.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final earningsRepositoryProvider = Provider<EarningsRepository>((Ref ref) {
  return EarningsRepository(dio: ref.watch(apiClientProvider));
});
