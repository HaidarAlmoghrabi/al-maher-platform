import 'package:adhan/adhan.dart';

enum PrayerCity { damascus, aleppo, homs, latakia }

extension PrayerCityDetails on PrayerCity {
  Coordinates get coordinates => switch (this) {
        PrayerCity.damascus => Coordinates(33.5138, 36.2765),
        PrayerCity.aleppo => Coordinates(36.2021, 37.1343),
        PrayerCity.homs => Coordinates(34.7324, 36.7137),
        PrayerCity.latakia => Coordinates(35.5317, 35.7901),
      };

  String label(bool isArabic) => switch ((this, isArabic)) {
        (PrayerCity.damascus, true) => 'دمشق',
        (PrayerCity.aleppo, true) => 'حلب',
        (PrayerCity.homs, true) => 'حمص',
        (PrayerCity.latakia, true) => 'اللاذقية',
        (PrayerCity.damascus, false) => 'Damascus',
        (PrayerCity.aleppo, false) => 'Aleppo',
        (PrayerCity.homs, false) => 'Homs',
        (PrayerCity.latakia, false) => 'Latakia',
      };
}
