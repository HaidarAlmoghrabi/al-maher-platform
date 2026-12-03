"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { fetchSurah, QURAN_SURAHS, type QuranSurah } from "./lib/quran";
import { getNextPrayer, getPrayerDay, type PrayerKey } from "./lib/prayer";
import { formatAudioDuration, QURAN_RECITERS, quranAudioUrl } from "./lib/quran-audio";
import { OFFLINE_WISDOM } from "./lib/wisdom-fallback";

type Locale = "ar" | "en";
type Props = {
  locale: Locale;
  dark: boolean;
  t: Record<string, string>;
  onLogin: () => void;
  onToggleLocale: () => void;
  onToggleTheme: () => void;
};
type AlertPreferences = {
  enabled: boolean;
  notifications: boolean;
  voice: string;
  prayers: Record<string, boolean>;
};
const PRAYERS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const DEFAULT_ALERTS: AlertPreferences = {
  enabled: false,
  notifications: false,
  voice: "haram",
  prayers: Object.fromEntries(PRAYERS.map((prayer) => [prayer, true])),
};
const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const AUDIO_CACHE = "al-maher-quran-v1";

function dayOfYear(date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86_400_000);
}

function formatTime(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Damascus",
  }).format(date);
}

export function PublicPortal({ locale, dark, t, onLogin, onToggleLocale, onToggleTheme }: Props) {
  const [section, setSection] = useState<"overview" | "quran" | "calendar" | "settings">("overview");
  const [now, setNow] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [selectedMonth, setSelectedMonth] = useState(() => new Date());
  const [surahNumber, setSurahNumber] = useState(1);
  const [surah, setSurah] = useState<QuranSurah | null>(null);
  const [search, setSearch] = useState("");
  const [fontSize, setFontSize] = useState(30);
  const [reciterId, setReciterId] = useState("afs");
  const [wisdom, setWisdom] = useState(() => OFFLINE_WISDOM[(dayOfYear(new Date()) - 1) % OFFLINE_WISDOM.length]);
  const [alerts, setAlerts] = useState<AlertPreferences>(DEFAULT_ALERTS);
  const [message, setMessage] = useState("");
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [downloaded, setDownloaded] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const tRef = useRef(t);
  tRef.current = t;
  const isArabic = locale === "ar";
  const labels = useMemo<Record<PrayerKey, string>>(() => ({
    fajr: t.prayerFajr,
    sunrise: t.prayerSunrise,
    dhuhr: t.prayerDhuhr,
    asr: t.prayerAsr,
    maghrib: t.prayerMaghrib,
    isha: t.prayerIsha,
  }), [t]);
  const reciter = QURAN_RECITERS.find((item) => item.id === reciterId) ?? QURAN_RECITERS[0];
  const currentAudioUrl = useMemo(() => quranAudioUrl(reciter, surahNumber), [reciter, surahNumber]);
  const prayerToday = getPrayerDay(now);
  const nextPrayer = getNextPrayer(now, prayerToday);
  const selectedPrayers = getPrayerDay(selectedDate);
  const remainingSeconds = nextPrayer ? Math.max(0, Math.floor((nextPrayer.time.getTime() - now.getTime()) / 1000)) : 0;
  const countdown = `${String(Math.floor(remainingSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    try {
      const saved = localStorage.getItem("al-maher:prayer-alerts");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AlertPreferences>;
        if (typeof parsed.enabled === "boolean" &&
            typeof parsed.notifications === "boolean" &&
            typeof parsed.voice === "string" &&
            parsed.prayers && typeof parsed.prayers === "object") {
          setAlerts({ ...DEFAULT_ALERTS, ...parsed, prayers: { ...DEFAULT_ALERTS.prayers, ...parsed.prayers } });
        }
      }
      const bookmark = localStorage.getItem("al-maher:quran:bookmark");
      if (bookmark) {
        const value = JSON.parse(bookmark) as { surah?: number };
        if (Number.isInteger(value.surah) && value.surah! >= 1 && value.surah! <= 114) setSurahNumber(value.surah!);
      }
    } catch (error) {
      console.error("Could not restore local public settings:", error);
      setMessage(t.error);
    }
    void fetch(`${API_BASE}/public/wisdom/today`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Wisdom request failed (${response.status})`);
        return response.json() as Promise<{ textAr?: string; textEn?: string } | null>;
      })
      .then((value) => {
        const text = isArabic ? value?.textAr : value?.textEn;
        if (text) setWisdom({ ar: value?.textAr ?? "", en: value?.textEn ?? "" });
      })
      .catch((error: unknown) => console.info("Using offline daily wisdom:", error));
    return () => window.clearInterval(timer);
  }, [isArabic, t.error]);

  useEffect(() => {
    if (section !== "quran") return;
    let active = true;
    setLoadingSurah(true);
    void fetchSurah(surahNumber)
      .then((data) => { if (active) setSurah(data); })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : t.error);
      })
      .finally(() => { if (active) setLoadingSurah(false); });
    return () => { active = false; };
  }, [section, surahNumber, t.error]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = currentAudioUrl;
    audio.load();
    setCurrentTime(0);
    setPlaying(false);
    if (typeof caches !== "undefined") {
      void caches.open(AUDIO_CACHE).then((cache) => cache.match(currentAudioUrl))
        .then((response) => setDownloaded(Boolean(response)))
        .catch((error: unknown) => console.error("Offline audio lookup failed:", error));
    }
  }, [currentAudioUrl]);

  const persistAlerts = useCallback((value: AlertPreferences) => {
    setAlerts(value);
    localStorage.setItem("al-maher:prayer-alerts", JSON.stringify(value));
  }, []);

  useEffect(() => {
    if (!alerts.enabled) return;
    const checkPrayerTime = () => {
      const date = new Date();
      const day = getPrayerDay(date);
      for (const prayer of PRAYERS) {
        if (!alerts.prayers[prayer]) continue;
        const time = day[prayer];
        if (time.getHours() !== date.getHours() || time.getMinutes() !== date.getMinutes()) continue;
        const marker = `${date.toLocaleDateString("en-CA", { timeZone: "Asia/Damascus" })}:${prayer}`;
        if (localStorage.getItem("al-maher:last-prayer-alert") === marker) continue;
        localStorage.setItem("al-maher:last-prayer-alert", marker);
        if (alerts.notifications && "Notification" in window && Notification.permission === "granted") {
          new Notification(`${tRef.current.prayerAlertNotice}: ${labels[prayer]}`);
        }
        const sound = new Audio(`/audio/adhan_${alerts.voice}.mp3`);
        void sound.play().catch((error: unknown) => {
          console.info("Prayer audio requires a browser interaction:", error);
        });
      }
    };
    const timer = window.setInterval(checkPrayerTime, 15_000);
    checkPrayerTime();
    return () => window.clearInterval(timer);
  }, [alerts, labels]);

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setMessage(t.notificationPermissionDenied);
      return;
    }
    const permission = await Notification.requestPermission();
    const allowed = permission === "granted";
    persistAlerts({ ...alerts, notifications: allowed });
    if (!allowed) setMessage(t.notificationPermissionDenied);
  }

  async function previewAlertSound() {
    try {
      const preview = new Audio(`/audio/adhan_${alerts.voice}.mp3`);
      await preview.play();
    } catch (error) {
      console.error("Prayer alert preview failed:", error);
      setMessage(t.prayerSoundUnavailable);
    }
  }

  async function downloadSurah() {
    setMessage("");
    try {
      const response = await fetch(currentAudioUrl, { mode: "cors" });
      if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
      await (await caches.open(AUDIO_CACHE)).put(currentAudioUrl, response.clone());
      setDownloaded(true);
    } catch (error) {
      console.error("Offline Quran download failed:", error);
      setMessage(t.offlineDownloadFailed);
    }
  }

  async function playSurah() {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      await audio.play();
      setPlaying(true);
    } catch (error) {
      console.error("Quran playback failed:", error);
      setMessage(t.error);
    }
  }

  async function copyWisdom() {
    try {
      await navigator.clipboard.writeText(isArabic ? wisdom.ar : wisdom.en);
      setMessage(t.success);
    } catch (error) {
      console.error("Wisdom copy failed:", error);
      setMessage(t.error);
    }
  }

  async function shareWisdom() {
    const text = isArabic ? wisdom.ar : wisdom.en;
    if (navigator.share) {
      try {
        await navigator.share({ title: t.dailyWisdom, text });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Wisdom sharing failed:", error);
        setMessage(t.error);
      }
      return;
    }
    await copyWisdom();
  }

  function selectSurah(number: number) {
    setSurahNumber(number);
    localStorage.setItem("al-maher:quran:bookmark", JSON.stringify({ surah: number, ayah: 1 }));
  }

  const monthTitle = new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", {
    month: "long", year: "numeric", timeZone: "Asia/Damascus",
  }).format(selectedMonth);
  const weekdayNames = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { weekday: "short" })
      .format(new Date(2026, 0, 5 + index)));
  const firstDay = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), 1);
  const calendarDays: (Date | null)[] = [
    ...Array.from({ length: (firstDay.getDay() + 6) % 7 }, () => null),
    ...Array.from({ length: new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0).getDate() },
      (_, index) => new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), index + 1, 12)),
  ];
  while (calendarDays.length % 7) calendarDays.push(null);

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir={isArabic ? "rtl" : "ltr"}>
      <header className="public-header">
        <div className="brand"><Image src="/logo.png" width={52} height={52} alt="" className="logo" /><div><strong>{t.title}</strong><span>{t.mosque}</span></div></div>
        <div className="public-actions">
          <button type="button" className="icon-button" aria-label={t.toggleTheme} onClick={onToggleTheme}>{dark ? "☼" : "☾"}</button>
          <button type="button" className="language-button" onClick={onToggleLocale}>{isArabic ? t.englishShort : t.arabicShort}</button>
          <button type="button" className="secondary-button" onClick={onLogin}>{t.loginToApp}</button>
        </div>
      </header>
      <section className="public-content">
        <div className="welcome">
          <div><p className="eyebrow">{t.mosque}</p><h1>{t.publicWelcome}</h1><p>{t.publicDescription}</p></div>
        </div>
        <nav className="public-tabs" aria-label={t.mainNavigation}>
          {(["overview", "quran", "calendar", "settings"] as const).map((item) => (
            <button type="button" key={item} className={section === item ? "active" : ""} onClick={() => setSection(item)}>
              {item === "overview" ? t.overview : item === "quran" ? t.quran : item === "calendar" ? t.fullCalendar : t.settings}
            </button>
          ))}
        </nav>
        {message && <div className="notice" role="status">{message}<button type="button" onClick={() => setMessage("")}>×</button></div>}
        {section === "overview" && <>
          <section className="calendar-card">
            <div className="calendar-top"><span className="location">◉ {t.location}</span><span className="hijri">{new Intl.DateTimeFormat(isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic", { dateStyle: "full", timeZone: "Asia/Damascus" }).format(now)}</span></div>
            <div className="calendar-main">
              <span className="ornament">{new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { weekday: "long", timeZone: "Asia/Damascus" }).format(now)}</span>
              <strong>{new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { dateStyle: "full", timeZone: "Asia/Damascus" }).format(now)}</strong>
              <span className="next-prayer">{t.nextPrayer}: {nextPrayer && labels[nextPrayer.key]} <b>{countdown}</b></span>
            </div>
            <div className="prayer-strip">{(["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as PrayerKey[]).map((prayer) => (
              <div className={`prayer ${nextPrayer?.key === prayer ? "next" : ""}`} key={prayer}>
                <span>{labels[prayer]}</span><b>{formatTime(prayerToday[prayer], locale)}</b>
              </div>
            ))}</div>
          </section>
          <section className="wisdom-card">
            <div><p className="eyebrow">{t.dailyWisdom}</p><blockquote>{isArabic ? wisdom.ar : wisdom.en}</blockquote></div>
            <div className="wisdom-actions">
              <button type="button" className="secondary-button" onClick={() => void copyWisdom()}>{t.copyWisdom}</button>
              <button type="button" className="secondary-button" onClick={() => void shareWisdom()}>{t.shareWisdom}</button>
            </div>
          </section>
        </>}
        {section === "calendar" && <>
          <div className="section-heading"><h2>{t.fullCalendar}</h2><div className="calendar-controls">
            <button type="button" className="secondary-button" aria-label={t.previousMonth} onClick={() => setSelectedMonth((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))}>‹</button>
            <strong>{monthTitle}</strong>
            <button type="button" className="secondary-button" aria-label={t.nextMonth} onClick={() => setSelectedMonth((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))}>›</button>
          </div></div>
          <div className="month-calendar">{weekdayNames.map((day) => <strong className="calendar-weekday" key={day}>{day}</strong>)}
            {calendarDays.map((day, index) => {
              if (!day) return <div key={`empty-${index}`} className="month-day empty" />;
              const prayer = getPrayerDay(day);
              const hijri = new Intl.DateTimeFormat(isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic", { day: "numeric", month: "short", timeZone: "Asia/Damascus" }).format(day);
              return <button type="button" className={`month-day ${day.toDateString() === selectedDate.toDateString() ? "today" : ""}`} key={day.toISOString()} onClick={() => setSelectedDate(day)}>
                <span className="month-day-number">{day.getDate()}</span><small>{hijri}</small><b>{formatTime(prayer.fajr, locale)}</b>
              </button>;
            })}
          </div>
          <section className="selected-prayers">
            <h2>{t.calendarSelectedDay} · {new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { dateStyle: "full" }).format(selectedDate)}</h2>
            <div className="prayer-strip">{(["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as PrayerKey[]).map((prayer) => (
              <div className="prayer" key={prayer}><span>{labels[prayer]}</span><b>{formatTime(selectedPrayers[prayer], locale)}</b></div>
            ))}</div>
          </section>
        </>}
        {section === "quran" && <>
          <div className="section-heading quran-heading"><div><h2>{t.quran}</h2><p className="muted">{t.quranSubtitle}</p></div>
            <div className="font-controls"><button type="button" className="secondary-button" onClick={() => setFontSize((value) => Math.max(22, value - 2))}>A−</button><button type="button" className="secondary-button" onClick={() => setFontSize((value) => Math.min(42, value + 2))}>A+</button></div>
          </div>
          <div className="reciter-controls"><label>{t.quranReciter}
            <select value={reciterId} onChange={(event) => setReciterId(event.target.value)}>{QURAN_RECITERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
            <button type="button" className="secondary-button" onClick={() => void downloadSurah()}>{downloaded ? `✓ ${t.downloaded}` : t.downloadSurah}</button>
          </div>
          <div className="quran-layout">
            <aside className="surah-index"><input className="surah-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.searchSurah} />
              <div className="surah-list">{QURAN_SURAHS.filter((item) => `${item.number} ${item.arabicName} ${item.englishName}`.toLowerCase().includes(search.toLowerCase())).map((item) => (
                <button type="button" className={`surah-item ${surahNumber === item.number ? "active" : ""}`} key={item.number} onClick={() => selectSurah(item.number)}>
                  <span className="surah-number">{item.number}</span><span><strong>{item.arabicName}</strong><small>{item.englishName} · {item.ayahCount} {t.ayahs}</small></span><small>{item.revelationType === "Meccan" ? t.meccan : t.medinan}</small>
                </button>
              ))}</div>
            </aside>
            <article className="quran-reader">
              <div className="reader-toolbar"><button type="button" className="secondary-button" disabled={surahNumber <= 1} onClick={() => selectSurah(surahNumber - 1)}>›</button>
                <button type="button" className="resume-button" onClick={() => {
                  try {
                    const saved = localStorage.getItem("al-maher:quran:bookmark");
                    if (!saved) return;
                    const bookmark = JSON.parse(saved) as { surah?: number; ayah?: number };
                    if (bookmark.surah && bookmark.surah !== surahNumber) selectSurah(bookmark.surah);
                    window.setTimeout(() => document.getElementById(`public-ayah-${bookmark.ayah ?? 1}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
                  } catch (error) {
                    console.error("Could not restore Quran bookmark:", error);
                    setMessage(t.error);
                  }
                }}>{t.resumeReading}</button>
                <button type="button" className="secondary-button" disabled={surahNumber >= 114} onClick={() => selectSurah(surahNumber + 1)}>‹</button>
              </div>
              {loadingSurah ? <div className="quran-loading">{t.loadingQuran}</div> : surah && <div className="quran-ayahs" style={{ fontSize: `${fontSize}px` }}>
                <div className="surah-title">{isArabic ? `سورة ${surah.name}` : surah.englishName}</div>
                {surahNumber !== 9 && <div className="basmallah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>}
                {surah.ayahs.map((ayah) => <span id={`public-ayah-${ayah.numberInSurah}`} className="quran-ayah" key={ayah.number} onClick={() => localStorage.setItem("al-maher:quran:bookmark", JSON.stringify({ surah: surahNumber, ayah: ayah.numberInSurah }))}>{ayah.text} <b>{ayah.numberInSurah}</b></span>)}
              </div>}
            </article>
          </div>
          <audio ref={audioRef} preload="metadata" onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)} onEnded={() => setPlaying(false)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          <div className="sticky-audio-player">
            <strong>{reciter.name} · {surah?.name ?? QURAN_SURAHS[surahNumber - 1]?.arabicName}</strong>
            <div className="audio-controls">
              <button type="button" className="secondary-button" aria-label="-10" onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.max(0, currentTime - 10); }}>−10</button>
              <button type="button" className="primary-button" onClick={() => playing ? audioRef.current?.pause() : void playSurah()}>{playing ? t.pause : t.play}</button>
              <button type="button" className="secondary-button" aria-label="+10" onClick={() => { if (audioRef.current) audioRef.current.currentTime = Math.min(duration, currentTime + 10); }}>+10</button>
              <span>{formatAudioDuration(currentTime)} / {Number.isFinite(duration) ? formatAudioDuration(duration) : "00:00"}</span>
            </div>
            <input aria-label={t.audioProgress} type="range" min="0" max={duration || 0} step="1" value={Math.min(currentTime, duration || 0)} onChange={(event) => { if (audioRef.current) audioRef.current.currentTime = Number(event.target.value); }} />
            <label className="volume-control">{t.volume}<input aria-label={t.volume} type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => {
              const next = Number(event.target.value);
              setVolume(next);
              if (audioRef.current) audioRef.current.volume = next;
            }} /></label>
          </div>
        </>}
        {section === "settings" && <section className="prayer-settings-card">
          <h2>{t.prayerSettings}</h2>
          <label className="setting-row"><span>{t.enableAdhan}</span><input type="checkbox" checked={alerts.enabled} onChange={(event) => persistAlerts({ ...alerts, enabled: event.target.checked })} /></label>
          <label className="setting-row"><span>{t.enableNotifications}</span><button type="button" className="secondary-button" onClick={() => void enableNotifications()}>{alerts.notifications ? t.active : t.enableNotifications}</button></label>
          <label className="setting-row"><span>{t.chooseMuezzin}</span><select value={alerts.voice} onChange={(event) => persistAlerts({ ...alerts, voice: event.target.value })}>
            <option value="haram">{t.voiceHaram}</option><option value="nabawi">{t.voiceNabawi}</option><option value="aqsa">{t.voiceAqsa}</option><option value="basit">{t.voiceBasit}</option>
          </select><button type="button" className="secondary-button" onClick={() => void previewAlertSound()}>{t.previewSound}</button></label>
          <p className="muted">{t.alertAudioSampleNotice}</p>
          <p className="muted">{t.browserAudioNotice}</p>
          <div className="settings-bulk"><button type="button" className="secondary-button" onClick={() => persistAlerts({ ...alerts, prayers: Object.fromEntries(PRAYERS.map((prayer) => [prayer, true])) })}>{t.prayerToggleAll}</button><button type="button" className="secondary-button" onClick={() => persistAlerts({ ...alerts, prayers: Object.fromEntries(PRAYERS.map((prayer) => [prayer, false])) })}>{t.prayerToggleNone}</button></div>
          {PRAYERS.map((prayer) => <label className="setting-row" key={prayer}><span>{labels[prayer]}</span><input type="checkbox" checked={alerts.prayers[prayer] ?? true} onChange={(event) => persistAlerts({ ...alerts, prayers: { ...alerts.prayers, [prayer]: event.target.checked } })} /></label>)}
        </section>}
      </section>
    </main>
  );
}
