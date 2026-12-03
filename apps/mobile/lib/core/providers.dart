import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'api_client.dart';
import 'prayer_city.dart';

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient());
final authUserProvider = StateProvider<Map<String, dynamic>?>((ref) => null);
final authLoadingProvider = StateProvider<bool>((ref) => true);
final guestModeProvider = StateProvider<bool>((ref) => false);
final localeProvider = StateProvider<Locale>((ref) => const Locale('ar'));
final themeModeProvider = StateProvider<ThemeMode>((ref) => ThemeMode.dark);
final prayerCityProvider = StateProvider<PrayerCity>((ref) => PrayerCity.damascus);
