import 'dart:async';
import 'dart:convert';
import 'package:adhan/adhan.dart';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:just_audio/just_audio.dart';
import 'package:intl/intl.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:showcaseview/showcaseview.dart';
import 'package:timezone/timezone.dart' as timezone;
import 'package:url_launcher/url_launcher.dart';
import 'l10n/app_localizations.dart';
import 'core/design_tokens.dart';
import 'core/api_client.dart';
import 'core/prayer_city.dart';
import 'core/prayer_notifications.dart';
import 'core/providers.dart';
import 'features/announcements/presentation/announcements_screen.dart';
import 'features/attendance/presentation/attendance_screen.dart';
import 'features/auth/presentation/login_screen.dart';
import 'features/lessons/presentation/lessons_screen.dart';
import 'features/practice/presentation/practice_screen.dart';
import 'features/practice/presentation/submission_review_screen.dart';

void main() => runApp(const ProviderScope(child: AlMaherApp()));
const _prayerPermissions = MethodChannel('al_maher/prayer_permissions');
const _themeStorage = FlutterSecureStorage();

class AlMaherApp extends ConsumerStatefulWidget {
  const AlMaherApp({super.key});

  @override
  ConsumerState<AlMaherApp> createState() => _AlMaherAppState();
}

class _AlMaherAppState extends ConsumerState<AlMaherApp> {
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    unawaited(_restoreThemeMode());
    Future<void>.microtask(_restoreSession);
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_checkAppVersion()));
  }

  Future<void> _restoreThemeMode() async {
    try {
      final saved = await _themeStorage.read(key: 'al_maher_theme_mode');
      final mode = switch (saved) {
        'dark' => ThemeMode.dark,
        'light' => ThemeMode.light,
        'system' => ThemeMode.system,
        _ => null,
      };
      if (mounted && mode != null) {
        ref.read(themeModeProvider.notifier).state = mode;
      }
    } catch (error) {
      debugPrint('Theme preference restore failed: $error');
    }
  }

  int _compareVersions(String current, String latest) {
    final left = current.split('.').map((part) => int.tryParse(part) ?? 0).toList();
    final right = latest.split('.').map((part) => int.tryParse(part) ?? 0).toList();
    final length = left.length > right.length ? left.length : right.length;
    for (var index = 0; index < length; index++) {
      final a = index < left.length ? left[index] : 0;
      final b = index < right.length ? right[index] : 0;
      if (a != b) return a.compareTo(b);
    }
    return 0;
  }

  Future<void> _checkAppVersion() async {
    try {
      final response = await ref.read(apiClientProvider).getAppVersion();
      if (!mounted) return;
      final installed = await PackageInfo.fromPlatform();
      if (!mounted) return;
      final latest = response['latestVersion'] as String;
      if (_compareVersions(installed.version, latest) >= 0 || !mounted) return;
      final downloadUrl = response['downloadUrl'] as String? ?? '';
      final requestedForceUpdate = response['forceUpdate'] as bool;
      final forceUpdate = requestedForceUpdate && downloadUrl.isNotEmpty;
      if (!mounted) return;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        final context = _navigatorKey.currentContext;
        if (context == null) return;
        final strings = AppLocalizations.of(context)!;
        unawaited(showDialog<void>(
          context: context,
          barrierDismissible: !forceUpdate,
          builder: (dialogContext) => PopScope(
            canPop: !forceUpdate,
            child: AlertDialog(
              title: Text(strings.versionUpdateTitle),
              content: Text(
                requestedForceUpdate && downloadUrl.isEmpty
                    ? strings.updateUnavailable
                    : forceUpdate
                        ? strings.forceUpdateBody
                        : strings.versionUpdateBody,
              ),
              actions: [
                if (!forceUpdate)
                  TextButton(
                    onPressed: () => Navigator.pop(dialogContext),
                    child: Text(strings.cancel),
                  ),
                FilledButton(
                  onPressed: downloadUrl.isEmpty
                      ? null
                      : () async => launchUrl(
                            Uri.parse(downloadUrl),
                            mode: LaunchMode.externalApplication,
                          ),
                  child: Text(downloadUrl.isEmpty ? strings.updateUnavailable : strings.updateNow),
                ),
              ],
            ),
          ),
        ));
      });
    } catch (error) {
      debugPrint('App version check failed: $error');
    }
  }

  Future<void> _restoreSession() async {
    try {
      final user = await ref.read(apiClientProvider).restoreSession();
      if (mounted) ref.read(authUserProvider.notifier).state = user;
    } catch (error) {
      debugPrint('Session restore failed: $error');
      await ref.read(apiClientProvider).clearSession();
    } finally {
      if (mounted) ref.read(authLoadingProvider.notifier).state = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = ref.watch(localeProvider);
    final themeMode = ref.watch(themeModeProvider);
    final authUser = ref.watch(authUserProvider);
    final authLoading = ref.watch(authLoadingProvider);
    final guestMode = ref.watch(guestModeProvider);
    return MaterialApp(
      navigatorKey: _navigatorKey,
      debugShowCheckedModeBanner: false,
      onGenerateTitle: (context) => AppLocalizations.of(context)!.appTitle,
      locale: locale,
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: const [
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      themeMode: themeMode,
      theme: ThemeData(
        brightness: Brightness.light,
        scaffoldBackgroundColor: const Color(0xFFFAF8F5),
        colorScheme: ColorScheme.fromSeed(seedColor: gold, brightness: Brightness.light),
        useMaterial3: true,
      ),
      darkTheme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: darkBackground,
        colorScheme: ColorScheme.fromSeed(
          seedColor: gold,
          brightness: Brightness.dark,
          surface: darkSurface,
          primary: gold,
          secondary: goldHighlight,
          onPrimary: darkBackground,
        ),
        useMaterial3: true,
      ),
      home: authLoading
          ? const _SplashScreen()
          : authUser == null && !guestMode
              ? const LoginScreen()
              : const HomeScreen(),
    );
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) => const Scaffold(
        body: Center(child: CircularProgressIndicator(color: gold)),
      );
}

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> with WidgetsBindingObserver {
  Timer? _timer;
  Timer? _rescheduleTimer;
  DateTime _now = DateTime.now();
  int _selectedIndex = 0;
  final AudioPlayer _previewPlayer = AudioPlayer();
  bool _exactAlarmsAllowed = false;
  bool _batteryOptimizationIgnored = false;
  bool _notificationsAllowed = false;
  String _adhanVoice = 'haram';
  Map<String, String> _prayerSounds = {
    for (var index = 0; index < 5; index++) '$index': 'TONE',
  };
  final GlobalKey _calendarTourKey = GlobalKey();
  final GlobalKey _lessonTourKey = GlobalKey();
  final GlobalKey _practiceTourKey = GlobalKey();
  final GlobalKey _announcementsTourKey = GlobalKey();
  late Future<Map<String, dynamic>> _wisdom;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    ShowcaseView.register(
      onFinish: _markTourSeen,
      onDismiss: (_) => _markTourSeen(),
    );
    WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_showTourIfNeeded()));
    unawaited(_restorePrayerSettings());
    unawaited(_refreshAndroidPermissions());
    _wisdom = ref.read(apiClientProvider).getWisdom(
      publicOnly: ref.read(guestModeProvider),
    );
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) {
        setState(() => _now = timezone.TZDateTime.now(
              timezone.getLocation('Asia/Damascus'),
            ));
      }
    });
    _rescheduleTimer = Timer.periodic(const Duration(hours: 6), (_) {
      unawaited(_reschedulePrayerAlerts());
    });
  }

  void _cycleThemeMode() {
    final mode = ref.read(themeModeProvider);
    final next = switch (mode) {
      ThemeMode.dark => ThemeMode.light,
      ThemeMode.light => ThemeMode.system,
      ThemeMode.system => ThemeMode.dark,
    };
    ref.read(themeModeProvider.notifier).state = next;
    unawaited(_persistThemeMode(next));
  }

  Future<void> _persistThemeMode(ThemeMode mode) async {
    try {
      await _themeStorage.write(key: 'al_maher_theme_mode', value: mode.name);
    } catch (error) {
      debugPrint('Theme preference save failed: $error');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(_refreshAndroidPermissions());
      unawaited(_reschedulePrayerAlerts());
    }
  }

  Future<void> _reschedulePrayerAlerts() async {
    try {
      await PrayerNotificationService.instance.scheduleNextSevenDays(
        city: ref.read(prayerCityProvider),
        prayerSounds: _prayerSounds,
        adhanVoice: _adhanVoice,
        isArabic: ref.read(localeProvider).languageCode == 'ar',
      );
    } catch (error) {
      debugPrint('Prayer alerts could not be refreshed: $error');
    }
  }

  Future<void> _markTourSeen() async {
    final userId = ref.read(authUserProvider)?['id'] as String?;
    if (userId != null) {
      await ref.read(apiClientProvider).writeLocalSetting('tour.seen.$userId', 'true');
    }
  }

  Future<void> _showTourIfNeeded() async {
    final userId = ref.read(authUserProvider)?['id'] as String?;
    if (userId == null) return;
    final hasSeenTour = await ref.read(apiClientProvider).readLocalSetting('tour.seen.$userId');
    if (hasSeenTour == 'true' || !mounted) return;
    ShowcaseView.get().startShowCase([
      _calendarTourKey,
      _lessonTourKey,
      _practiceTourKey,
      _announcementsTourKey,
    ]);
  }

  void _startTour() {
    ShowcaseView.get().startShowCase([
      _calendarTourKey,
      _lessonTourKey,
      _practiceTourKey,
      _announcementsTourKey,
    ]);
  }

  Future<void> _restorePrayerSettings() async {
    try {
      await PrayerNotificationService.instance.initialize();
      final savedCity = await ref.read(apiClientProvider).readLocalSetting('prayer.city');
      final city = PrayerCity.values.firstWhere(
        (value) => value.name == savedCity,
        orElse: () => PrayerCity.damascus,
      );
      final savedSounds = await ref.read(apiClientProvider).readLocalSetting('prayer.sounds');
      final savedVoice = await ref.read(apiClientProvider).readLocalSetting('prayer.voice');
      final Map<String, String> sounds;
      if (savedSounds != null) {
        final decoded = jsonDecode(savedSounds);
        if (decoded is! Map<String, dynamic>) {
          throw const FormatException('Stored prayer alert settings are invalid.');
        }
        sounds = decoded.map((key, value) {
          if (value is! String || !{'ADHAN', 'TONE', 'NONE'}.contains(value)) {
            throw const FormatException('Stored prayer alert sound is invalid.');
          }
          return MapEntry(key, value);
        });
      } else {
        final savedAlerts = await ref.read(apiClientProvider).readLocalSetting('prayer.enabled');
        final enabled = savedAlerts == null
            ? {'0', '1', '2', '3', '4'}
            : (jsonDecode(savedAlerts) as List<dynamic>).whereType<String>().toSet();
        sounds = {
          for (var index = 0; index < 5; index++)
            '$index': enabled.contains('$index') ? 'TONE' : 'NONE',
        };
      }
      if (!mounted) return;
      ref.read(prayerCityProvider.notifier).state = city;
      setState(() {
        _prayerSounds = sounds;
        if (savedVoice != null && {'haram', 'nabawi', 'aqsa', 'basit'}.contains(savedVoice)) {
          _adhanVoice = savedVoice;
        }
        _now = timezone.TZDateTime.now(timezone.getLocation('Asia/Damascus'));
      });
      await PrayerNotificationService.instance.scheduleNextSevenDays(
        city: city,
        prayerSounds: sounds,
        adhanVoice: _adhanVoice,
        isArabic: ref.read(localeProvider).languageCode == 'ar',
      );
    } catch (error) {
      debugPrint('Prayer alerts could not be scheduled: $error');
    }
  }

  Future<void> _refreshAndroidPermissions() async {
    if (defaultTargetPlatform != TargetPlatform.android) return;
    try {
      final exact = await _prayerPermissions.invokeMethod<bool>('exactAlarmsAllowed') ?? false;
      final battery = await _prayerPermissions.invokeMethod<bool>('batteryOptimizationIgnored') ?? false;
      if (mounted) {
        setState(() {
          _exactAlarmsAllowed = exact;
          _batteryOptimizationIgnored = battery;
        });
      }
    } on PlatformException catch (error) {
      debugPrint('Could not read Android prayer permissions: ${error.message}');
    } on MissingPluginException catch (error) {
      debugPrint('Android prayer permission bridge is unavailable: $error');
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _rescheduleTimer?.cancel();
    unawaited(_previewPlayer.dispose());
    ShowcaseView.get().unregister();
    super.dispose();
  }

  PrayerTimes get _prayerTimes => PrayerTimes(
        ref.read(prayerCityProvider).coordinates,
        DateComponents.from(_now),
        CalculationMethod.muslim_world_league.getParameters(),
      );

  List<DateTime> _damascusPrayerTimes(PrayerTimes times, DateTime date) {
    final location = timezone.getLocation('Asia/Damascus');
    return [
      times.fajr,
      times.sunrise,
      times.dhuhr,
      times.asr,
      times.maghrib,
      times.isha,
    ]
        .map((time) => timezone.TZDateTime(
              location,
              date.year,
              date.month,
              date.day,
              time.hour,
              time.minute,
            ))
        .toList();
  }

  DateTime get _nextPrayerTime {
    final dailyTimes = _damascusPrayerTimes(_prayerTimes, _now);
    final upcoming = [dailyTimes[0], ...dailyTimes.skip(2)]
        .where((time) => time.isAfter(_now));
    if (upcoming.isNotEmpty) return upcoming.first;
    final tomorrow = _now.add(const Duration(days: 1));
    final tomorrowTimes = PrayerTimes(
      ref.read(prayerCityProvider).coordinates,
      DateComponents.from(tomorrow),
      CalculationMethod.muslim_world_league.getParameters(),
    );
    return _damascusPrayerTimes(tomorrowTimes, tomorrow).first;
  }

  String _formatTime(DateTime time, Locale locale) =>
      DateFormat.jm(locale.toLanguageTag()).format(time);

  Future<void> _showPrayerSettings(AppLocalizations strings, bool isArabic) async {
    var city = ref.read(prayerCityProvider);
    if (defaultTargetPlatform == TargetPlatform.android) {
      await _refreshAndroidPermissions();
    }
    if (!mounted) return;
    final sounds = Map<String, String>.from(_prayerSounds);
    var voice = _adhanVoice;
    var notificationsAllowed = _notificationsAllowed;
    var exactAlarmsAllowed = _exactAlarmsAllowed;
    var batteryOptimizationIgnored = _batteryOptimizationIgnored;
    final prayerLabels = isArabic
        ? ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء']
        : ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, updateDialog) => AlertDialog(
          title: Text(strings.prayerAlerts),
          content: SizedBox(
            width: 400,
            height: 600,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<PrayerCity>(
                    initialValue: city,
                    decoration: InputDecoration(labelText: strings.selectCity),
                    items: PrayerCity.values
                        .map((option) => DropdownMenuItem(
                              value: option,
                              child: Text(option.label(isArabic)),
                            ))
                        .toList(),
                    onChanged: (value) {
                      if (value != null) updateDialog(() => city = value);
                    },
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: voice,
                    decoration: InputDecoration(labelText: strings.prayerMuezzin),
                    items: [
                      DropdownMenuItem(value: 'haram', child: Text(strings.voiceMakkah)),
                      DropdownMenuItem(value: 'nabawi', child: Text(strings.voiceNabawi)),
                      DropdownMenuItem(value: 'aqsa', child: Text(strings.voiceAqsa)),
                      DropdownMenuItem(value: 'basit', child: Text(strings.voiceAbdulBasit)),
                    ],
                    onChanged: (value) {
                      if (value != null) updateDialog(() => voice = value);
                    },
                  ),
                  TextButton.icon(
                    onPressed: () async {
                      final messenger = ScaffoldMessenger.of(context);
                      try {
                        await _previewPlayer.setAsset('assets/audio/adhan.mp3');
                        await _previewPlayer.play();
                      } catch (error) {
                        messenger.showSnackBar(SnackBar(content: Text(error.toString())));
                      }
                    },
                    icon: const Icon(Icons.play_arrow),
                    label: Text(strings.previewAdhan),
                  ),
                  Text(strings.prayerSoundSampleNotice, style: Theme.of(context).textTheme.bodySmall),
                  if (defaultTargetPlatform == TargetPlatform.android) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(strings.notificationPermission),
                      subtitle: Text(notificationsAllowed ? strings.permissionGranted : strings.permissionRequired),
                      trailing: TextButton(
                        onPressed: () async {
                          final allowed = await PrayerNotificationService.instance.requestNotificationsPermission();
                          updateDialog(() => notificationsAllowed = allowed);
                          if (mounted) setState(() => _notificationsAllowed = allowed);
                        },
                        child: Text(strings.requestPermission),
                      ),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(strings.exactAlarmPermission),
                      subtitle: Text(exactAlarmsAllowed ? strings.permissionGranted : strings.permissionRequired),
                      trailing: TextButton(
                        onPressed: () async {
                          await _prayerPermissions.invokeMethod<void>('requestExactAlarmPermission');
                          await _refreshAndroidPermissions();
                          updateDialog(() => exactAlarmsAllowed = _exactAlarmsAllowed);
                        },
                        child: Text(strings.requestPermission),
                      ),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(strings.batteryOptimizationPermission),
                      subtitle: Text(batteryOptimizationIgnored ? strings.permissionGranted : strings.permissionRequired),
                      trailing: TextButton(
                        onPressed: () async {
                          await _prayerPermissions.invokeMethod<void>('requestBatteryOptimizationExemption');
                          await _refreshAndroidPermissions();
                          updateDialog(() => batteryOptimizationIgnored = _batteryOptimizationIgnored);
                        },
                        child: Text(strings.requestPermission),
                      ),
                    ),
                  ],
                  Row(
                    children: [
                      Expanded(child: TextButton(onPressed: () => updateDialog(() {
                        for (var index = 0; index < prayerLabels.length; index++) {
                          sounds['$index'] = 'ADHAN';
                        }
                      }), child: Text(strings.enableAllPrayers))),
                      Expanded(child: TextButton(onPressed: () => updateDialog(() {
                        for (var index = 0; index < prayerLabels.length; index++) {
                          sounds['$index'] = 'NONE';
                        }
                      }), child: Text(strings.disableAllPrayers))),
                    ],
                  ),
                  for (var index = 0; index < prayerLabels.length; index++)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(
                        children: [
                          Expanded(child: Text(prayerLabels[index])),
                          DropdownButton<String>(
                            value: sounds['$index'] ?? 'TONE',
                            items: [
                              DropdownMenuItem(value: 'ADHAN', child: Text(strings.prayerSoundAdhan)),
                              DropdownMenuItem(value: 'TONE', child: Text(strings.prayerSoundTone)),
                              DropdownMenuItem(value: 'NONE', child: Text(strings.prayerSoundSilent)),
                            ],
                            onChanged: (value) {
                              if (value != null) updateDialog(() => sounds['$index'] = value);
                            },
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(strings.cancel),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(strings.saveSettings),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true) return;
    try {
      await ref.read(apiClientProvider).writeLocalSetting('prayer.city', city.name);
      await ref.read(apiClientProvider).writeLocalSetting(
            'prayer.sounds',
            jsonEncode(sounds),
          );
      await ref.read(apiClientProvider).writeLocalSetting('prayer.voice', voice);
      ref.read(prayerCityProvider.notifier).state = city;
      setState(() {
        _prayerSounds = sounds;
        _adhanVoice = voice;
      });
      await PrayerNotificationService.instance.scheduleNextSevenDays(
        city: city,
        prayerSounds: sounds,
        adhanVoice: voice,
        isArabic: isArabic,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(error.toString())),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppLocalizations.of(context)!;
    final locale = ref.watch(localeProvider);
    final themeMode = ref.watch(themeModeProvider);
    final isArabic = locale.languageCode == 'ar';
    final isGuest = ref.watch(guestModeProvider);
    final times = _prayerTimes;
    final remaining = _nextPrayerTime.difference(_now);
    final labels = isArabic
        ? ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء']
        : ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    final prayerLabels = [
      for (var index = 0; index < labels.length; index++)
        (labels[index], _damascusPrayerTimes(times, _now)[index]),
    ];
    final user = ref.watch(authUserProvider) ?? {};
    final isSupervisor = user['role'] == 'SUPERVISOR';
    final pages = isGuest
        ? <Widget>[
            _homePage(strings, locale, prayerLabels, remaining, isGuest),
            const AnnouncementsScreen(publicOnly: true),
          ]
        : <Widget>[
            _homePage(strings, locale, prayerLabels, remaining, isGuest),
            const LessonsScreen(),
            isSupervisor ? const AttendanceScreen() : const PracticeScreen(),
            if (isSupervisor) const SubmissionReviewScreen(),
            const AnnouncementsScreen(),
          ];
    final navLabels = isGuest
        ? <String>[strings.home, strings.announcements]
        : <String>[
            strings.home,
            strings.lessons,
            isSupervisor ? strings.attendance : strings.practice,
            if (isSupervisor) strings.submissions,
            strings.announcements,
          ];
    final navIcons = isGuest
        ? <IconData>[Icons.home_outlined, Icons.campaign_outlined]
        : <IconData>[
            Icons.home_outlined,
            Icons.menu_book_outlined,
            isSupervisor ? Icons.checklist : Icons.mic_none,
            if (isSupervisor) Icons.headphones_outlined,
            Icons.campaign_outlined,
          ];
    Widget navigationIcon(int index) {
      final icon = Icon(navIcons[index]);
      if (index == 1) {
        return Showcase(
          key: _lessonTourKey,
          title: strings.tourLessonsTitle,
          description: strings.tourLessonsDescription,
          child: icon,
        );
      }
      if (index == (isSupervisor ? 3 : 2)) {
        return Showcase(
          key: _practiceTourKey,
          title: strings.tourPracticeTitle,
          description: strings.tourPracticeDescription,
          child: icon,
        );
      }
      if (index == navIcons.length - 1) {
        return Showcase(
          key: _announcementsTourKey,
          title: strings.tourAnnouncementsTitle,
          description: strings.tourAnnouncementsDescription,
          child: icon,
        );
      }
      return icon;
    }
    return Scaffold(
        appBar: AppBar(
          leading: Padding(
            padding: const EdgeInsets.all(7),
            child: Image.asset('assets/images/logo.png', fit: BoxFit.contain),
          ),
          title: Text(strings.appTitle, style: const TextStyle(color: gold, fontWeight: FontWeight.bold)),
          actions: [
            IconButton(
              tooltip: isArabic ? 'اللغة' : 'Language',
              onPressed: () => ref.read(localeProvider.notifier).state =
                  isArabic ? const Locale('en') : const Locale('ar'),
              icon: const Icon(Icons.language),
            ),
            IconButton(
              tooltip: strings.prayerAlerts,
              onPressed: () => _showPrayerSettings(strings, isArabic),
              icon: const Icon(Icons.notifications_active_outlined),
            ),
            IconButton(
              tooltip: themeMode == ThemeMode.dark
                  ? strings.themeDark
                  : themeMode == ThemeMode.light
                      ? strings.themeLight
                      : strings.themeSystem,
              onPressed: _cycleThemeMode,
              icon: Icon(themeMode == ThemeMode.dark
                  ? Icons.light_mode_outlined
                  : themeMode == ThemeMode.light
                      ? Icons.dark_mode_outlined
                      : Icons.brightness_auto_outlined),
            ),
            IconButton(
              tooltip: strings.replayTour,
              onPressed: _startTour,
              icon: const Icon(Icons.help_outline),
            ),
            if (isGuest)
              IconButton(
                tooltip: strings.signInToAccount,
                onPressed: () => ref.read(guestModeProvider.notifier).state = false,
                icon: const Icon(Icons.login),
              )
            else
              IconButton(
                tooltip: strings.logout,
                onPressed: () async {
                  await ref.read(apiClientProvider).logout();
                  if (mounted) {
                    ref.read(authUserProvider.notifier).state = null;
                    ref.read(guestModeProvider.notifier).state = false;
                  }
                },
                icon: const Icon(Icons.logout),
              ),
          ],
        ),
        body: IndexedStack(index: _selectedIndex, children: pages),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (index) => setState(() => _selectedIndex = index),
          destinations: [
            for (var index = 0; index < navLabels.length; index++)
              NavigationDestination(
                icon: navigationIcon(index),
                label: navLabels[index],
              ),
          ],
        ),
    );
  }

  Widget _homePage(
    AppLocalizations strings,
    Locale locale,
    List<(String, DateTime)> prayerLabels,
    Duration remaining,
    bool isGuest,
  ) {
    final isArabic = locale.languageCode == 'ar';
    return ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Text(
          '${strings.mosqueName} · ${ref.watch(prayerCityProvider).label(isArabic)}',
          style: Theme.of(context).textTheme.titleSmall,
        ),
        const SizedBox(height: 18),
        Showcase(
          key: _calendarTourKey,
          title: strings.tourCalendarTitle,
          description: strings.tourCalendarDescription,
          child: Card(
            shape: RoundedRectangleBorder(
              side: const BorderSide(color: gold, width: 0.8),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                Text(DateFormat.yMMMMEEEEd(locale.toLanguageTag()).format(_now), textAlign: TextAlign.center),
                const SizedBox(height: 14),
                Text(strings.nextPrayer, style: const TextStyle(color: green)),
                const SizedBox(height: 4),
                Text(
                  '${remaining.inHours.toString().padLeft(2, '0')}:${(remaining.inMinutes % 60).toString().padLeft(2, '0')}:${(remaining.inSeconds % 60).toString().padLeft(2, '0')}',
                  style: const TextStyle(color: green, fontSize: 30, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  height: 64,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: prayerLabels.map((entry) => Container(
                      margin: const EdgeInsetsDirectional.only(end: 8),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      decoration: BoxDecoration(border: Border.all(color: gold.withValues(alpha: 0.35)), borderRadius: BorderRadius.circular(12)),
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Text(entry.$1, style: const TextStyle(color: gold)),
                        Text(_formatTime(entry.$2, locale)),
                      ]),
                    )).toList(),
                  ),
                ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 20),
        Text(strings.greeting, style: Theme.of(context).textTheme.headlineSmall),
        if (isGuest) ...[
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const Icon(Icons.menu_book_outlined, color: gold),
              title: Text(strings.publicReading),
              subtitle: Text(strings.openPublicWebsite),
              trailing: const Icon(Icons.open_in_new),
              onTap: () async {
                final uri = Uri.parse(publicWebUrl);
                if (!await launchUrl(uri, mode: LaunchMode.externalApplication) && mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text(strings.openPublicWebsite)),
                  );
                }
              },
            ),
          ),
        ],
        const SizedBox(height: 12),
        FutureBuilder<Map<String, dynamic>>(
          future: _wisdom,
          builder: (context, snapshot) {
            if (snapshot.hasError) return const SizedBox.shrink();
            final item = snapshot.data;
            if (item == null || item.isEmpty) return const SizedBox.shrink();
            final wisdom = isArabic ? item['textAr'] : item['textEn'];
            return Card(
              shape: RoundedRectangleBorder(
                side: BorderSide(color: gold.withValues(alpha: 0.45)),
                borderRadius: BorderRadius.circular(14),
              ),
              child: ListTile(
                leading: const Icon(Icons.auto_awesome, color: gold),
                title: Text(strings.dailyWisdom),
                subtitle: Text(wisdom as String? ?? ''),
              ),
            );
          },
        ),
      ],
    );
  }
}
