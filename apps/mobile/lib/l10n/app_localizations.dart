import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
      : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
  ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('ar'),
    Locale('en')
  ];

  /// No description provided for @appTitle.
  ///
  /// In en, this message translates to:
  /// **'Al-Maher bil-Quran'**
  String get appTitle;

  /// No description provided for @themeDark.
  ///
  /// In en, this message translates to:
  /// **'Dark appearance'**
  String get themeDark;

  /// No description provided for @themeLight.
  ///
  /// In en, this message translates to:
  /// **'Light appearance'**
  String get themeLight;

  /// No description provided for @themeSystem.
  ///
  /// In en, this message translates to:
  /// **'Use device appearance'**
  String get themeSystem;

  /// No description provided for @mosqueName.
  ///
  /// In en, this message translates to:
  /// **'Al-Iman Mosque · Al-Mazra\'a'**
  String get mosqueName;

  /// No description provided for @greeting.
  ///
  /// In en, this message translates to:
  /// **'Assalamu alaikum'**
  String get greeting;

  /// No description provided for @prayerTimes.
  ///
  /// In en, this message translates to:
  /// **'Prayer times'**
  String get prayerTimes;

  /// No description provided for @nextPrayer.
  ///
  /// In en, this message translates to:
  /// **'Next prayer'**
  String get nextPrayer;

  /// No description provided for @lessons.
  ///
  /// In en, this message translates to:
  /// **'Lessons'**
  String get lessons;

  /// No description provided for @attendance.
  ///
  /// In en, this message translates to:
  /// **'Attendance'**
  String get attendance;

  /// No description provided for @practice.
  ///
  /// In en, this message translates to:
  /// **'Audio practice'**
  String get practice;

  /// No description provided for @home.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get home;

  /// No description provided for @announcements.
  ///
  /// In en, this message translates to:
  /// **'Announcements'**
  String get announcements;

  /// No description provided for @logout.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get logout;

  /// No description provided for @loading.
  ///
  /// In en, this message translates to:
  /// **'Loading…'**
  String get loading;

  /// No description provided for @noLessons.
  ///
  /// In en, this message translates to:
  /// **'No lessons have been published yet'**
  String get noLessons;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get retry;

  /// No description provided for @generalLecture.
  ///
  /// In en, this message translates to:
  /// **'General lecture'**
  String get generalLecture;

  /// No description provided for @week.
  ///
  /// In en, this message translates to:
  /// **'Week'**
  String get week;

  /// No description provided for @playLesson.
  ///
  /// In en, this message translates to:
  /// **'Play lesson'**
  String get playLesson;

  /// No description provided for @recitationPractice.
  ///
  /// In en, this message translates to:
  /// **'Recitation practice'**
  String get recitationPractice;

  /// No description provided for @practiceDescription.
  ///
  /// In en, this message translates to:
  /// **'Record your recitation for this lesson and send it to your supervisor.'**
  String get practiceDescription;

  /// No description provided for @selectLesson.
  ///
  /// In en, this message translates to:
  /// **'Select lesson'**
  String get selectLesson;

  /// No description provided for @chooseLessonFirst.
  ///
  /// In en, this message translates to:
  /// **'Choose a lesson first'**
  String get chooseLessonFirst;

  /// No description provided for @microphonePermission.
  ///
  /// In en, this message translates to:
  /// **'Microphone permission is required to record'**
  String get microphonePermission;

  /// No description provided for @recording.
  ///
  /// In en, this message translates to:
  /// **'Recording… tap to stop'**
  String get recording;

  /// No description provided for @startRecording.
  ///
  /// In en, this message translates to:
  /// **'Tap to start recording'**
  String get startRecording;

  /// No description provided for @sendToSupervisor.
  ///
  /// In en, this message translates to:
  /// **'Send to supervisor'**
  String get sendToSupervisor;

  /// No description provided for @sending.
  ///
  /// In en, this message translates to:
  /// **'Sending…'**
  String get sending;

  /// No description provided for @submissionSent.
  ///
  /// In en, this message translates to:
  /// **'Recitation sent to your supervisor'**
  String get submissionSent;

  /// No description provided for @todayAttendance.
  ///
  /// In en, this message translates to:
  /// **'Today\'s attendance'**
  String get todayAttendance;

  /// No description provided for @noStudents.
  ///
  /// In en, this message translates to:
  /// **'No students are assigned to this circle'**
  String get noStudents;

  /// No description provided for @saveAttendance.
  ///
  /// In en, this message translates to:
  /// **'Save attendance'**
  String get saveAttendance;

  /// No description provided for @saving.
  ///
  /// In en, this message translates to:
  /// **'Saving…'**
  String get saving;

  /// No description provided for @attendanceSaved.
  ///
  /// In en, this message translates to:
  /// **'Attendance saved'**
  String get attendanceSaved;

  /// No description provided for @noAnnouncements.
  ///
  /// In en, this message translates to:
  /// **'No announcements yet'**
  String get noAnnouncements;

  /// No description provided for @dailyWisdom.
  ///
  /// In en, this message translates to:
  /// **'Daily wisdom'**
  String get dailyWisdom;

  /// No description provided for @city.
  ///
  /// In en, this message translates to:
  /// **'City'**
  String get city;

  /// No description provided for @prayerAlerts.
  ///
  /// In en, this message translates to:
  /// **'Prayer alerts'**
  String get prayerAlerts;

  /// No description provided for @selectCity.
  ///
  /// In en, this message translates to:
  /// **'Select city'**
  String get selectCity;

  /// No description provided for @saveSettings.
  ///
  /// In en, this message translates to:
  /// **'Save settings'**
  String get saveSettings;

  /// No description provided for @submissions.
  ///
  /// In en, this message translates to:
  /// **'Recitations'**
  String get submissions;

  /// No description provided for @noSubmissions.
  ///
  /// In en, this message translates to:
  /// **'No recitations have been submitted yet'**
  String get noSubmissions;

  /// No description provided for @playRecording.
  ///
  /// In en, this message translates to:
  /// **'Play recording'**
  String get playRecording;

  /// No description provided for @stopPlayback.
  ///
  /// In en, this message translates to:
  /// **'Stop playback'**
  String get stopPlayback;

  /// No description provided for @approve.
  ///
  /// In en, this message translates to:
  /// **'Approve recitation'**
  String get approve;

  /// No description provided for @approved.
  ///
  /// In en, this message translates to:
  /// **'Reviewed'**
  String get approved;

  /// No description provided for @needsRetry.
  ///
  /// In en, this message translates to:
  /// **'Needs another attempt'**
  String get needsRetry;

  /// No description provided for @prayerSound.
  ///
  /// In en, this message translates to:
  /// **'Alert sound'**
  String get prayerSound;

  /// No description provided for @prayerSoundAdhan.
  ///
  /// In en, this message translates to:
  /// **'Adhan'**
  String get prayerSoundAdhan;

  /// No description provided for @prayerSoundTone.
  ///
  /// In en, this message translates to:
  /// **'Beep'**
  String get prayerSoundTone;

  /// No description provided for @prayerSoundSilent.
  ///
  /// In en, this message translates to:
  /// **'Silent'**
  String get prayerSoundSilent;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @replayTour.
  ///
  /// In en, this message translates to:
  /// **'Replay introduction'**
  String get replayTour;

  /// No description provided for @tourCalendarTitle.
  ///
  /// In en, this message translates to:
  /// **'Calendar and prayer times'**
  String get tourCalendarTitle;

  /// No description provided for @tourCalendarDescription.
  ///
  /// In en, this message translates to:
  /// **'See today\'s date and prayer times. Tap the alert icon to choose an adhan, beep, or silent reminder for each prayer.'**
  String get tourCalendarDescription;

  /// No description provided for @tourLessonsTitle.
  ///
  /// In en, this message translates to:
  /// **'Weekly lesson'**
  String get tourLessonsTitle;

  /// No description provided for @tourLessonsDescription.
  ///
  /// In en, this message translates to:
  /// **'Watch the weekly video for the two assigned Quran pages and browse lesson history.'**
  String get tourLessonsDescription;

  /// No description provided for @tourPracticeTitle.
  ///
  /// In en, this message translates to:
  /// **'Recitation practice'**
  String get tourPracticeTitle;

  /// No description provided for @tourPracticeDescription.
  ///
  /// In en, this message translates to:
  /// **'Record your recitation and send it directly to your circle supervisor.'**
  String get tourPracticeDescription;

  /// No description provided for @tourAnnouncementsTitle.
  ///
  /// In en, this message translates to:
  /// **'Announcements and wisdom'**
  String get tourAnnouncementsTitle;

  /// No description provided for @tourAnnouncementsDescription.
  ///
  /// In en, this message translates to:
  /// **'Read circle announcements and the daily wisdom here.'**
  String get tourAnnouncementsDescription;

  /// No description provided for @versionUpdateTitle.
  ///
  /// In en, this message translates to:
  /// **'App update available'**
  String get versionUpdateTitle;

  /// No description provided for @versionUpdateBody.
  ///
  /// In en, this message translates to:
  /// **'A newer version of Al-Maher is ready to install.'**
  String get versionUpdateBody;

  /// No description provided for @forceUpdateBody.
  ///
  /// In en, this message translates to:
  /// **'Please update Al-Maher to continue using the app.'**
  String get forceUpdateBody;

  /// No description provided for @updateNow.
  ///
  /// In en, this message translates to:
  /// **'Download update'**
  String get updateNow;

  /// No description provided for @updateUnavailable.
  ///
  /// In en, this message translates to:
  /// **'The update link is not configured. Contact the administrator.'**
  String get updateUnavailable;

  /// No description provided for @enableAllPrayers.
  ///
  /// In en, this message translates to:
  /// **'Enable all prayers'**
  String get enableAllPrayers;

  /// No description provided for @disableAllPrayers.
  ///
  /// In en, this message translates to:
  /// **'Disable all prayers'**
  String get disableAllPrayers;

  /// No description provided for @previewAdhan.
  ///
  /// In en, this message translates to:
  /// **'Preview sound'**
  String get previewAdhan;

  /// No description provided for @exactAlarmPermission.
  ///
  /// In en, this message translates to:
  /// **'Allow exact alarms'**
  String get exactAlarmPermission;

  /// No description provided for @batteryOptimizationPermission.
  ///
  /// In en, this message translates to:
  /// **'Allow running without battery optimization'**
  String get batteryOptimizationPermission;

  /// No description provided for @permissionGranted.
  ///
  /// In en, this message translates to:
  /// **'Allowed'**
  String get permissionGranted;

  /// No description provided for @permissionRequired.
  ///
  /// In en, this message translates to:
  /// **'Permission required'**
  String get permissionRequired;

  /// No description provided for @requestPermission.
  ///
  /// In en, this message translates to:
  /// **'Open permission settings'**
  String get requestPermission;

  /// No description provided for @voiceMakkah.
  ///
  /// In en, this message translates to:
  /// **'Grand Mosque in Makkah'**
  String get voiceMakkah;

  /// No description provided for @voiceNabawi.
  ///
  /// In en, this message translates to:
  /// **'Prophet\'s Mosque'**
  String get voiceNabawi;

  /// No description provided for @voiceAqsa.
  ///
  /// In en, this message translates to:
  /// **'Al-Aqsa Mosque'**
  String get voiceAqsa;

  /// No description provided for @voiceAbdulBasit.
  ///
  /// In en, this message translates to:
  /// **'Abdul Basit'**
  String get voiceAbdulBasit;

  /// No description provided for @prayerSoundSampleNotice.
  ///
  /// In en, this message translates to:
  /// **'The bundled audio is a temporary sample; replace it with a licensed adhan recording before release.'**
  String get prayerSoundSampleNotice;

  /// No description provided for @continueAsGuest.
  ///
  /// In en, this message translates to:
  /// **'Continue as guest'**
  String get continueAsGuest;

  /// No description provided for @signInToAccount.
  ///
  /// In en, this message translates to:
  /// **'Sign in to your account'**
  String get signInToAccount;

  /// No description provided for @publicReading.
  ///
  /// In en, this message translates to:
  /// **'Read the Quran'**
  String get publicReading;

  /// No description provided for @openPublicWebsite.
  ///
  /// In en, this message translates to:
  /// **'Open public website'**
  String get openPublicWebsite;

  /// No description provided for @prayerMuezzin.
  ///
  /// In en, this message translates to:
  /// **'Choose muezzin'**
  String get prayerMuezzin;

  /// No description provided for @notificationPermission.
  ///
  /// In en, this message translates to:
  /// **'Notification permission'**
  String get notificationPermission;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
      'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
      'an issue with the localizations generation tool. Please file an issue '
      'on GitHub with a reproducible sample app and the gen-l10n configuration '
      'that was used.');
}
