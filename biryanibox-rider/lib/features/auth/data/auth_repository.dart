import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/exceptions/app_exception.dart';
import '../../../core/services/api_client.dart';
import '../../../core/services/api_error_mapper.dart';
import '../../../core/services/token_store.dart';
import '../domain/rider_user.dart';

/// Talks to the existing ERP auth endpoints (`/auth/login`, `/auth/logout`,
/// `/auth/forgot-password`) and the rider API (`/riders/*`).
class AuthRepository {
  AuthRepository({required this.dio, required this.tokens});

  final Dio dio;
  final TokenStore tokens;

  /// Signs a rider in with the email and password created at registration.
  ///
  /// Only `delivery` accounts are accepted: other ERP roles get a clear error
  /// and never receive a stored token.
  Future<RiderUser> login({required String email, required String password}) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>(
        '/auth/login',
        data: <String, dynamic>{'email': email.trim(), 'password': password},
      );
      final Map<String, dynamic>? body = asJsonMap(res.data);
      final String? token = body?['token']?.toString();
      final Map<String, dynamic>? userJson = asJsonMap(body?['user']);
      if (token == null || token.isEmpty || userJson == null) {
        throw const AppException(
          'Unexpected response from the server. Please try again.',
          code: 'server',
        );
      }

      final String role = (userJson['role'] ?? '').toString().toLowerCase();
      if (role != 'delivery' && role != 'rider') {
        throw const AppException(
          'This app is for delivery riders only. Please sign in with a rider account.',
          code: 'role',
        );
      }

      final RiderUser user = RiderUser.fromJson(userJson);
      await tokens.save(token);
      return user;
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Resolves the signed-in rider from the stored token.
  Future<RiderUser> fetchMe() async {
    try {
      final Response<dynamic> res = await dio.get<dynamic>('/riders/me');
      final Map<String, dynamic>? data = asJsonMap(asJsonMap(res.data)?['data']);
      if (data == null) {
        throw const AppException(
          'Unexpected response from the server. Please try again.',
          code: 'server',
        );
      }
      return RiderUser.fromJson(data);
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Submits the multi-step registration form. Returns the server's message
  /// (the account stays pending until the owner approves it).
  Future<String> register(Map<String, dynamic> payload) async {
    try {
      final Response<dynamic> res = await dio.post<dynamic>('/riders/register', data: payload);
      final String? message = asJsonMap(res.data)?['message']?.toString();
      return (message == null || message.isEmpty)
          ? 'Registration submitted. Your account is awaiting owner approval.'
          : message;
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Uploads a KYC file and returns its public URL.
  Future<String> uploadDocument({
    required String filePath,
    String filename = 'document.jpg',
    String kind = 'document',
  }) async {
    try {
      final FormData form = FormData.fromMap(<String, dynamic>{
        'kind': kind,
        'file': await MultipartFile.fromFile(
          filePath,
          filename: filename,
          contentType: _mediaTypeFor(filename),
        ),
      });
      final Response<dynamic> res = await dio.post<dynamic>(
        '/riders/upload-document',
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
        'Could not read the selected file. Please pick it again.',
        code: 'upload',
      );
    }
  }

  /// Requests a password reset email through the existing ERP endpoint.
  Future<void> forgotPassword(String email) async {
    try {
      await dio.post<dynamic>('/auth/forgot-password', data: <String, dynamic>{'email': email.trim()});
    } on DioException catch (err) {
      throw mapDioError(err);
    }
  }

  /// Best-effort server logout: the JWT is stateless, so clearing the local
  /// token is what actually ends the session.
  Future<void> logout() async {
    try {
      await dio.post<dynamic>('/auth/logout');
    } catch (_) {
      // Ignore: the local token is cleared by the controller regardless.
    }
  }
}

final authRepositoryProvider = Provider<AuthRepository>((Ref ref) {
  return AuthRepository(
    dio: ref.watch(apiClientProvider),
    tokens: ref.watch(tokenStoreProvider),
  );
});

DioMediaType _mediaTypeFor(String filename) {
  final String lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return DioMediaType('image', 'png');
  if (lower.endsWith('.webp')) return DioMediaType('image', 'webp');
  if (lower.endsWith('.pdf')) return DioMediaType('application', 'pdf');
  return DioMediaType('image', 'jpeg');
}
