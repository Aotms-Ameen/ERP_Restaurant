import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../domain/rider_delivery.dart';

/// Reads the rider's delivery request queues and performs accept/skip.
class OrdersRepository {
  OrdersRepository({required this.dio});

  final Dio dio;

  /// Open delivery requests, decorated with pickup distance, ETA, payment
  /// summary and the expiry countdown. Optional `lat`/`lng` let the server
  /// compute the pickup distance from the rider's current position.
  Future<AvailableFeed> fetchAvailable({double? lat, double? lng}) async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>(
        '/deliveries/available',
        queryParameters: <String, dynamic>{
          if (lat != null && lng != null) 'lat': lat,
          if (lat != null && lng != null) 'lng': lng,
        },
      );
      final Map<String, dynamic>? body = asJsonMap(res.data);
      if (body == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return AvailableFeed.fromJson(body);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// The single delivery this rider is currently working on, if any.
  Future<RiderDelivery?> fetchActive() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/deliveries/my-active');
      final Map<String, dynamic>? body = asJsonMap(res.data);
      if (body == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      final Map<String, dynamic>? data = asJsonMap(body['data']);
      return data == null ? null : RiderDelivery.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Completed (delivered / paid) deliveries for the History tab.
  Future<List<RiderDelivery>> fetchCompleted() async {
    return _fetchList('/deliveries/completed');
  }

  /// Requests this rider skipped, with the stored reason.
  Future<List<RiderDelivery>> fetchSkipped() async {
    return _fetchList('/deliveries/my-skipped');
  }

  /// Claims a pending request. The server guards against double-accept; a
  /// 409 means another rider won the race, a 400 means the request expired.
  Future<RiderDelivery> accept(String id) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>('/deliveries/$id/accept');
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return RiderDelivery.fromJson(data);
    } on DioException catch (err) {
      // Keep the server's code so the UI does not drop the card when the
      // rejection is only because the rider is still on another trip.
      final Map<String, dynamic>? body = asJsonMap(err.response?.data);
      if (body?['code'] == 'active_delivery_exists') {
        throw AppException(
          body?['message']?.toString() ??
              'Complete your active delivery before accepting another order.',
          code: 'active_delivery_exists',
        );
      }
      throw mapDioError(err);
    }
  }

  /// Rejects a pending request with an optional reason; managers are notified
  /// by the backend and the request is hidden from this rider's list.
  Future<RiderDelivery> skip(String id, {String? reason}) async {
    try {
      final String? cleaned = reason?.trim();
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/skip',
        data: <String, dynamic>{
          if (cleaned != null && cleaned.isNotEmpty) 'reason': cleaned,
        },
      );
      final Map<String, dynamic>? data = envelopeData(res.data);
      if (data == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      return RiderDelivery.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Marks the rider as arrived at the restaurant (pickup step 2). Idempotent
  /// server-side; managers and the counter are notified to share the OTP.
  Future<RiderDelivery> reachedRestaurant(String id, {double? lat, double? lng}) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/reached-restaurant',
        data: <String, dynamic>{
          if (lat != null && lng != null) 'lat': lat,
          if (lat != null && lng != null) 'lng': lng,
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Verifies the pickup OTP shown on the counter screen. The plain code is
  /// never sent back; the response carries `pickup_otp_verified_at`.
  Future<RiderDelivery> verifyPickupOtp(String id, String otp) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/pickup-otp/verify',
        data: <String, dynamic>{'pickup_otp': otp.trim()},
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Confirms pickup (`assigned` → `picked_up`). Sends the pickup OTP when the
  /// rider has not verified it separately so the backend can accept it in one
  /// call.
  Future<RiderDelivery> confirmPickup(String id, {String? otp}) async {
    try {
      final String? cleaned = otp?.trim();
      final Response<dynamic> res = await dio.patch<dynamic>(
        '/deliveries/$id/status',
        data: <String, dynamic>{
          'status': 'picked_up',
          if (cleaned != null && cleaned.isNotEmpty) 'pickup_otp': cleaned,
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Marks the rider as arrived at the customer (delivery step 1). Also moves
  /// a picked-up delivery to `in_transit` and triggers the delivery OTP on
  /// WhatsApp. Idempotent server-side.
  Future<RiderDelivery> reachedCustomer(String id, {double? lat, double? lng}) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/reached-customer',
        data: <String, dynamic>{
          if (lat != null && lng != null) 'lat': lat,
          if (lat != null && lng != null) 'lng': lng,
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Verifies the 4-digit delivery OTP sent to the customer on WhatsApp. The
  /// plain code is never sent back; the response carries
  /// `delivery_otp_verified_at`.
  Future<RiderDelivery> verifyDeliveryOtp(String id, String otp) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/delivery-otp/verify',
        data: <String, dynamic>{'delivery_otp': otp.trim()},
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Asks the backend to send a fresh delivery OTP to the customer. Returns the
  /// server message (or a fallback when none was provided).
  Future<String> resendDeliveryOtp(String id) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>('/deliveries/$id/delivery-otp/resend');
      final String? message = asJsonMap(res.data)?['message']?.toString().trim();
      return (message == null || message.isEmpty)
          ? 'A new delivery OTP has been sent to the customer on WhatsApp.'
          : message;
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Confirms handover (`delivered`). Sends the delivery OTP when the rider has
  /// not verified it separately so the backend can accept it in one call, and
  /// the uploaded proof-of-delivery URL when a photo was attached.
  Future<RiderDelivery> confirmDelivery(String id, {String? otp, String? proofUrl}) async {
    try {
      final String? cleanedOtp = otp?.trim();
      final String? cleanedProof = proofUrl?.trim();
      final Response<dynamic> res = await dio.patch<dynamic>(
        '/deliveries/$id/status',
        data: <String, dynamic>{
          'status': 'delivered',
          if (cleanedOtp != null && cleanedOtp.isNotEmpty) 'delivery_otp': cleanedOtp,
          if (cleanedProof != null && cleanedProof.isNotEmpty)
            'proof_of_delivery_url': cleanedProof,
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Marks the delivery settled (`delivered` → `paid`), closing the trip.
  Future<RiderDelivery> markPaid(String id) async {
    try {
      final Response<dynamic> res = await dio.patch<dynamic>(
        '/deliveries/$id/status',
        data: <String, dynamic>{'status': 'paid'},
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Reports a failed delivery with the reason. Managers are notified and, for
  /// picked-up orders, the backend starts a return to the restaurant.
  Future<RiderDelivery> failDelivery(String id, {required String reason}) async {
    try {
      final Response<dynamic> res = await dio.patch<dynamic>(
        '/deliveries/$id/status',
        data: <String, dynamic>{
          'status': 'failed',
          'failure_reason': reason.trim(),
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Marks a failed, picked-up order as handed back to the restaurant.
  Future<RiderDelivery> markReturned(String id, {String? remarks}) async {
    try {
      final String? cleaned = remarks?.trim();
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/returned',
        data: <String, dynamic>{
          if (cleaned != null && cleaned.isNotEmpty) 'remarks': cleaned,
        },
      );
      return _deliveryFromEnvelope(res.data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Uploads a proof-of-delivery photo and returns its public URL.
  Future<String> uploadProofOfDelivery(
    String id, {
    required String filePath,
    String filename = 'proof.jpg',
  }) async {
    try {
      final FormData form = FormData.fromMap(<String, dynamic>{
        'file': await MultipartFile.fromFile(
          filePath,
          filename: filename,
          contentType: _proofMediaTypeFor(filename),
        ),
      });
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/proof-of-delivery',
        data: form,
        options: Options(contentType: 'multipart/form-data'),
      );
      final String? url = asJsonMap(asJsonMap(res.data)?['data'])?['url']?.toString();
      if (url == null || url.isEmpty) {
        throw const AppException('Upload did not return a file URL.', code: 'server');
      }
      return url;
    } on DioException catch (err) {
      throw mapDioError(err);
    } on AppException {
      rethrow;
    } catch (_) {
      throw const AppException(
        'Could not read the selected photo. Please pick it again.',
        code: 'upload',
      );
    }
  }

  /// Reports a problem at pickup (missing items, damaged package, incorrect
  /// order, restaurant delay). Managers and the counter are notified.
  Future<void> reportIssue(
    String id, {
    required String issueType,
    String? description,
    String? imageUrl,
  }) async {
    try {
      final String? note = description?.trim();
      final String? image = imageUrl?.trim();
      final Response<dynamic> res = await dio.post<dynamic>(
        '/deliveries/$id/issues',
        data: <String, dynamic>{
          'issue_type': issueType,
          if (note != null && note.isNotEmpty) 'description': note,
          if (image != null && image.isNotEmpty) 'image_url': image,
        },
      );
      if (asJsonMap(res.data) == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  RiderDelivery _deliveryFromEnvelope(Object? body) {
    final Map<String, dynamic>? data = envelopeData(body);
    if (data == null) {
      throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
    }
    return RiderDelivery.fromJson(data);
  }

  DioMediaType _proofMediaTypeFor(String filename) {
    final String lower = filename.toLowerCase();
    if (lower.endsWith('.png')) return DioMediaType('image', 'png');
    if (lower.endsWith('.webp')) return DioMediaType('image', 'webp');
    return DioMediaType('image', 'jpeg');
  }

  Future<List<RiderDelivery>> _fetchList(String path) async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>(path);
      final Map<String, dynamic>? body = asJsonMap(res.data);
      if (body == null) {
        throw const AppException('Unexpected response from the server. Please try again.', code: 'server');
      }
      final List<RiderDelivery> items = <RiderDelivery>[];
      final Object? raw = body['data'];
      if (raw is List) {
        for (final Object? row in raw) {
          final Map<String, dynamic>? json = asJsonMap(row);
          if (json != null) items.add(RiderDelivery.fromJson(json));
        }
      }
      return items;
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }
}

final ordersRepositoryProvider = Provider<OrdersRepository>((Ref ref) {
  return OrdersRepository(dio: ref.watch(apiClientProvider));
});
