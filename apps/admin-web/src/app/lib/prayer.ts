import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export type PrayerDay = Record<PrayerKey, Date>;

export const DAMASCUS_COORDINATES = { latitude: 33.5102, longitude: 36.29128 };

export function getPrayerDay(date: Date): PrayerDay {
  const coordinates = new Coordinates(DAMASCUS_COORDINATES.latitude, DAMASCUS_COORDINATES.longitude);
  const parameters = CalculationMethod.MuslimWorldLeague();
  parameters.madhab = Madhab.Shafi;
  const times = new PrayerTimes(coordinates, date, parameters);
  return {
    fajr: times.fajr,
    sunrise: times.sunrise,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    isha: times.isha,
  };
}

export function getNextPrayer(date: Date, prayers: PrayerDay): { key: PrayerKey; time: Date } | null {
  const keys: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
  const upcoming = keys.find((key) => prayers[key].getTime() > date.getTime());
  if (upcoming) return { key: upcoming, time: prayers[upcoming] };
  const tomorrow = new Date(date);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextDay = getPrayerDay(tomorrow);
  return { key: "fajr", time: nextDay.fajr };
}
