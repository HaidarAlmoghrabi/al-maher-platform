import 'package:adhan/adhan.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('Damascus prayer times follow the expected order for a known date', () {
    final prayers = PrayerTimes(
      Coordinates(33.5138, 36.2765),
      DateComponents(2026, 12, 1),
      CalculationMethod.muslim_world_league.getParameters(),
    );
    expect(prayers.fajr.isBefore(prayers.dhuhr), isTrue);
    expect(prayers.dhuhr.isBefore(prayers.asr), isTrue);
    expect(prayers.asr.isBefore(prayers.maghrib), isTrue);
    expect(prayers.maghrib.isBefore(prayers.isha), isTrue);
  });
}
