import 'package:dio/dio.dart';
import '../exceptions/app_exception.dart';

/// Converts a Dio failure into the [AppException] the UI layer understands.
///
/// The `code` lets screens react without parsing messages: `network`,
/// `unauthorized`, `pending_approval`, `forbidden`, `conflict`, `validation`
/// and `server`.
AppException mapDioError(DioException error) {
  final int? status = error.response?.statusCode;
  final Map<String, dynamic>? body = asJsonMap(error.response?.data);
  final String? serverMessage = body?['message']?.toString().trim();

  if (status == null) {
    // No response at all: offline, DNS failure, timeout or refused socket.
    return const AppException(
      'Unable to reach the server. Check your internet connection and try again.',
      code: 'network',
    );
  }

  final String message = (serverMessage != null && serverMessage.isNotEmpty)
      ? serverMessage
      : 'Something went wrong (HTTP $status). Please try again.';

  if (status == 401) return AppException(message, code: 'unauthorized');
  if (status == 403) {
    if (message.toLowerCase().contains('awaiting owner approval')) {
      return AppException(message, code: 'pending_approval');
    }
    return AppException(message, code: 'forbidden');
  }
  if (status == 409) return AppException(message, code: 'conflict');
  if (status == 400) return AppException(message, code: 'validation');
  return AppException(message, code: 'server');
}

/// Reads a JSON object from a decoded body, tolerating `Map<dynamic, dynamic>`.
Map<String, dynamic>? asJsonMap(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) {
    return value.map((Object? key, Object? val) => MapEntry(key.toString(), val));
  }
  return null;
}

/// Unwraps the `data` object of a `{ success, data }` API envelope.
Map<String, dynamic>? envelopeData(Object? body) => asJsonMap(asJsonMap(body)?['data']);
