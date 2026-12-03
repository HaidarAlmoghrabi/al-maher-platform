import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

const apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://10.0.2.2:4000',
);
const publicWebUrl = String.fromEnvironment(
  'PUBLIC_WEB_URL',
  defaultValue: 'https://al-maher-web.onrender.com',
);

class ApiClient {
  ApiClient()
      : _storage = const FlutterSecureStorage(),
        _dio = Dio(BaseOptions(
          baseUrl: apiBaseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 20),
          headers: const {'Content-Type': 'application/json'},
        )) {
    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await _storage.read(key: 'accessToken');
        if (token != null &&
            options.path != '/auth/login' &&
            options.path != '/auth/refresh') {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        final request = error.requestOptions;
        if (error.response?.statusCode != 401 ||
            request.extra['retried'] == true ||
            request.path == '/auth/login' ||
            request.path == '/auth/refresh') {
          handler.next(error);
          return;
        }
        final refreshToken = await _storage.read(key: 'refreshToken');
        if (refreshToken == null) {
          handler.next(error);
          return;
        }
        try {
          final response = await _dio.post<Map<String, dynamic>>(
            '/auth/refresh',
            data: {'refreshToken': refreshToken},
          );
          final access = response.data?['accessToken'] as String?;
          final refresh = response.data?['refreshToken'] as String?;
          if (access == null || refresh == null) {
            handler.next(error);
            return;
          }
          await _storage.write(key: 'accessToken', value: access);
          await _storage.write(key: 'refreshToken', value: refresh);
          request
            ..extra['retried'] = true
            ..headers['Authorization'] = 'Bearer $access';
          handler.resolve(await _dio.fetch<dynamic>(request));
        } on DioException {
          await clearSession();
          handler.next(error);
        }
      },
    ));
  }

  final FlutterSecureStorage _storage;
  final Dio _dio;

  Future<String?> readAccessToken() => _storage.read(key: 'accessToken');

  Future<Map<String, dynamic>?> restoreSession() async {
    final token = await _storage.read(key: 'accessToken');
    final savedUser = await _storage.read(key: 'user');
    if (token == null || savedUser == null) return null;
    try {
      await _dio.get<void>('/me');
      return _decodeUser(savedUser);
    } on DioException {
      await clearSession();
      return null;
    }
  }

  Map<String, dynamic> _decodeUser(String value) {
    final decoded = jsonDecode(value);
    if (decoded is! Map<String, dynamic>) {
      throw const FormatException('Stored user profile is invalid.');
    }
    return decoded;
  }

  Future<Map<String, dynamic>> login(String username, String password) async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/auth/login',
      data: {'username': username, 'password': password},
    );
    final data = response.data;
    final access = data?['accessToken'] as String?;
    final refresh = data?['refreshToken'] as String?;
    final user = data?['user'] as Map<String, dynamic>?;
    if (access == null || refresh == null || user == null) {
      throw const FormatException('The server returned an invalid login response.');
    }
    await _storage.write(key: 'accessToken', value: access);
    await _storage.write(key: 'refreshToken', value: refresh);
    await _storage.write(
      key: 'user',
      value: jsonEncode(user),
    );
    return user;
  }

  Future<void> logout() async {
    final refreshToken = await _storage.read(key: 'refreshToken');
    if (refreshToken != null) {
      try {
        await _dio.post<void>('/auth/logout', data: {'refreshToken': refreshToken});
      } on DioException {
        // Clear local credentials even if the server is unavailable.
      }
    }
    await clearSession();
  }

  Future<void> clearSession() async {
    await _storage.delete(key: 'accessToken');
    await _storage.delete(key: 'refreshToken');
    await _storage.delete(key: 'user');
  }

  Future<String?> readLocalSetting(String key) =>
      _storage.read(key: 'settings.$key');

  Future<void> writeLocalSetting(String key, String value) =>
      _storage.write(key: 'settings.$key', value: value);

  Future<Map<String, dynamic>> getWisdom({bool publicOnly = false}) async =>
      (await _dio.get<Map<String, dynamic>>(
        publicOnly ? '/public/wisdom/today' : '/wisdom/today',
      )).data ??
      <String, dynamic>{};

  Future<Map<String, dynamic>> getAppVersion() async {
    final response = await _dio.get<Map<String, dynamic>>('/api/app-version');
    final data = response.data;
    if (data == null || data['latestVersion'] is! String || data['forceUpdate'] is! bool) {
      throw const FormatException('The server returned an invalid app version response.');
    }
    return data;
  }

  Future<List<Map<String, dynamic>>> getLessons() async =>
      _items(await _dio.get<Map<String, dynamic>>('/lessons'));

  Future<List<Map<String, dynamic>>> getStudents() async =>
      _items(await _dio.get<Map<String, dynamic>>('/users'));

  Future<List<Map<String, dynamic>>> getAnnouncements({bool publicOnly = false}) async =>
      _items(await _dio.get<Map<String, dynamic>>(
        publicOnly ? '/public/announcements' : '/announcements',
      ));

  Future<List<Map<String, dynamic>>> getSubmissions() async =>
      _items(await _dio.get<Map<String, dynamic>>('/submissions'));

  Future<String> getSubmissionPlaybackUrl(String submissionId) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/media/submission-playback-url',
      queryParameters: {'submissionId': submissionId},
    );
    final url = response.data?['url'] as String?;
    if (url == null) throw const FormatException('No recording is available.');
    return url;
  }

  Future<void> reviewSubmission(String id, {required bool approved}) async {
    await _dio.patch<void>(
      '/submissions/$id/review',
      data: {'status': approved ? 'REVIEWED' : 'NEEDS_RETRY'},
    );
  }

  List<Map<String, dynamic>> _items(Response<Map<String, dynamic>> response) =>
      ((response.data?['items'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .toList();

  Future<String> getPlaybackUrl(String lessonId) async {
    final response = await _dio.get<Map<String, dynamic>>(
      '/media/playback-url',
      queryParameters: {'lessonId': lessonId},
    );
    final url = response.data?['url'] as String?;
    if (url == null) throw const FormatException('No video is available for this lesson.');
    return url;
  }

  Future<void> submitAudio({
    required String lessonId,
    required Uint8List bytes,
    required String contentType,
  }) async {
    final response = await _dio.post<Map<String, dynamic>>(
      '/uploads/presign',
      data: {'contentType': contentType, 'contentLength': bytes.length},
    );
    final key = response.data?['key'] as String?;
    final url = response.data?['url'] as String?;
    if (key == null || url == null) {
      throw const FormatException('The server returned an invalid upload URL.');
    }
    await Dio().put<void>(
      url,
      data: bytes,
      options: Options(headers: {'Content-Type': contentType}),
    );
    await _dio.post<void>(
      '/submissions',
      data: {'lessonId': lessonId, 'storageKey': key},
    );
  }

  Future<void> recordAttendance({
    required String circleId,
    required String studentId,
    required String date,
    required bool present,
  }) async {
    await _dio.post<void>('/attendance', data: {
      'circleId': circleId,
      'studentId': studentId,
      'sessionDate': date,
      'status': present ? 'PRESENT' : 'ABSENT',
    });
  }
}
