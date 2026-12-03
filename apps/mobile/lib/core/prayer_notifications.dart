import 'package:adhan/adhan.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest.dart' as timezone_data;
import 'package:timezone/timezone.dart' as timezone;
import 'prayer_city.dart';

class PrayerNotificationService {
  PrayerNotificationService._();

  static final PrayerNotificationService instance = PrayerNotificationService._();
  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _initialized = false;
  late final timezone.Location _damascus;

  Future<void> initialize() async {
    if (_initialized) return;
    timezone_data.initializeTimeZones();
    _damascus = timezone.getLocation('Asia/Damascus');
    timezone.setLocalLocation(_damascus);
    const settings = InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      iOS: DarwinInitializationSettings(),
    );
    await _plugin.initialize(settings);
    _initialized = true;
  }

  Future<bool> requestNotificationsPermission() async {
    final android = _plugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (android != null) {
      return await android.requestNotificationsPermission() ?? false;
    }
    final ios = _plugin
        .resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>();
    return await ios?.requestPermissions(alert: true, badge: true, sound: true) ?? false;
  }

  Future<bool> requestExactAlarmsPermission() async {
    final android = _plugin
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    return await android?.requestExactAlarmsPermission() ?? false;
  }

  Future<void> scheduleNextSevenDays({
    required PrayerCity city,
    required Map<String, String> prayerSounds,
    required String adhanVoice,
    required bool isArabic,
  }) async {
    if (!{'haram', 'nabawi', 'aqsa', 'basit'}.contains(adhanVoice)) {
      throw FormatException('Unknown adhan voice: $adhanVoice');
    }
    await initialize();
    await _plugin.cancelAll();
    final now = timezone.TZDateTime.now(_damascus);
    const prayerNames = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
    const englishNames = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    for (var dayOffset = 0; dayOffset < 7; dayOffset++) {
      final date = timezone.TZDateTime(
        _damascus,
        now.year,
        now.month,
        now.day + dayOffset,
      );
      final prayerTimes = PrayerTimes(
        city.coordinates,
        DateComponents(date.year, date.month, date.day),
        CalculationMethod.muslim_world_league.getParameters(),
      );
      final times = [
        prayerTimes.fajr,
        prayerTimes.dhuhr,
        prayerTimes.asr,
        prayerTimes.maghrib,
        prayerTimes.isha,
      ];
      for (var index = 0; index < times.length; index++) {
        final prayerId = index.toString();
        final sound = prayerSounds[prayerId] ?? 'TONE';
        if (sound == 'NONE') continue;
        if (sound != 'ADHAN' && sound != 'TONE') {
          throw FormatException('Unknown prayer alert sound: $sound');
        }
        final soundName = sound == 'ADHAN' ? 'adhan_$adhanVoice' : 'tone';
        final time = times[index];
        final scheduled = timezone.TZDateTime(
          _damascus,
          date.year,
          date.month,
          date.day,
          time.hour,
          time.minute,
        );
        if (!scheduled.isAfter(now)) continue;
        await _plugin.zonedSchedule(
          dayOffset * 10 + index,
          isArabic ? prayerNames[index] : englishNames[index],
          isArabic ? 'حان الآن وقت الصلاة' : 'It is time for prayer',
          scheduled,
          NotificationDetails(
            android: AndroidNotificationDetails(
              'prayer_times_${adhanVoice}_$sound',
              isArabic ? 'تنبيهات الصلاة' : 'Prayer times',
              channelDescription: isArabic ? 'تنبيهات محلية لمواقيت الصلاة' : 'Local prayer-time reminders',
              importance: Importance.max,
              priority: Priority.high,
              sound: RawResourceAndroidNotificationSound(soundName),
            ),
            iOS: DarwinNotificationDetails(sound: sound == 'ADHAN' ? 'adhan.mp3' : 'tone.mp3'),
          ),
          androidScheduleMode: AndroidScheduleMode.exactAllowWhileIdle,
          uiLocalNotificationDateInterpretation:
              UILocalNotificationDateInterpretation.absoluteTime,
        );
      }
    }
  }
}
