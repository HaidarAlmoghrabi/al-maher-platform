import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export type PrayerDay = Record<PrayerKey, Date>;

export const DAMASCUS_COORDINATES = { latitude: 33.5102, longitude: 36.29128 };

function damascusDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Damascus",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

export function getPrayerDay(date: Date): PrayerDay {
  const coordinates = new Coordinates(DAMASCUS_COORDINATES.latitude, DAMASCUS_COORDINATES.longitude);
  const parameters = CalculationMethod.MuslimWorldLeague();
  parameters.madhab = Madhab.Shafi;
  const { year, month, day } = damascusDateParts(date);
  const damascusCalendarDate = new Date(year, month - 1, day, 12);
  const times = new PrayerTimes(coordinates, damascusCalendarDate, parameters);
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
  const keys: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
  const upcoming = keys.find((key) => prayers[key].getTime() > date.getTime());
  if (upcoming) return { key: upcoming, time: prayers[upcoming] };
  const { year, month, day } = damascusDateParts(date);
  const tomorrow = new Date(year, month - 1, day + 1, 12);
  const nextDay = getPrayerDay(tomorrow);
  return { key: "fajr", time: nextDay.fajr };
}
