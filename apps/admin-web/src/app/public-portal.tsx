"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { fetchSurah, QURAN_SURAHS, type QuranSurah } from "./lib/quran";
import { getNextPrayer, getPrayerDay, type PrayerKey } from "./lib/prayer";
import { QURAN_RECITERS, quranAudioUrl } from "./lib/quran-audio";
import { QuranToolsSheet } from "./quran-tools-sheet";
import { QuranReaderView } from "./quran-reader-view";
import { useBackNavigation } from "./lib/use-back-navigation";
import { OFFLINE_WISDOM } from "./lib/wisdom-fallback";
import type { ThemeMode } from "./lib/use-theme-mode";

type Locale = "ar" | "en";
type Props = {
  locale: Locale;
  dark: boolean;
  themeMode: ThemeMode;
  installPromptAvailable: boolean;
  t: Record<string, string>;
  onLogin: () => void;
  onToggleLocale: () => void;
  onToggleTheme: () => void;
  onThemeModeChange: (mode: ThemeMode) => void;
  onInstallPwa: () => void;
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
const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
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
    numberingSystem: "latn",
    timeZone: "Asia/Damascus",
  }).format(date);
}

const ICON_PATHS: Record<PrayerKey, string> = {
  fajr: "M3 18h18M7 18a5 5 0 0 1 10 0M12 6v2M5.6 9.6 7 11M18.4 9.6 17 11",
  sunrise: "M3 19h18M7 19a5 5 0 0 1 10 0M12 5v6M9.5 7.5 12 5l2.5 2.5",
  dhuhr: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  asr: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  maghrib: "M3 19h18M7 19a5 5 0 0 1 10 0M12 10V5M9.5 8.5 12 11l2.5-2.5",
  isha: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
};

function PrayerIcon({ id }: { id: PrayerKey }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON_PATHS[id]} /></svg>;
}

export function PublicPortal({ locale, dark, themeMode, installPromptAvailable, t, onLogin, onToggleLocale, onToggleTheme, onThemeModeChange, onInstallPwa }: Props) {
  const [section, setSection] = useState<"overview" | "quran" | "settings">("overview");
  const [now, setNow] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [showCalendarPicker, setShowCalendarPicker] = useState(false);
  const [calendarInput, setCalendarInput] = useState("");
  const [surahNumber, setSurahNumber] = useState(1);
  const [surah, setSurah] = useState<QuranSurah | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [fontSize, setFontSize] = useState(30);
  const [reciterId, setReciterId] = useState("afs");
  const [wisdom, setWisdom] = useState(() => OFFLINE_WISDOM[(dayOfYear(new Date()) - 1) % OFFLINE_WISDOM.length]);
  const [alerts, setAlerts] = useState<AlertPreferences>(DEFAULT_ALERTS);
  const [message, setMessage] = useState("");
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  useBackNavigation(() => {
    if (toolsOpen) { setToolsOpen(false); return true; }
    if (section !== "overview") { setSection("overview"); return true; }
    return false;
  }, () => setMessage(isArabic ? "اضغط رجوع مرة أخرى للخروج" : "Press back again to exit"));
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const isArabic = locale === "ar";
  const goHome = () => { setSection("overview"); setToolsOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const labels = useMemo<Record<PrayerKey, string>>(() => ({
    fajr: t.prayerFajr,
    sunrise: t.prayerSunrise,
    dhuhr: t.prayerDhuhr,
    asr: t.prayerAsr,
    maghrib: t.prayerMaghrib,
    isha: t.prayerIsha,
  }), [t]);
  const reciter = QURAN_RECITERS.find((item) => item.id === reciterId) ?? QURAN_RECITERS[0];
  const themeTitle = themeMode === "dark" ? t.themeDark : themeMode === "light" ? t.themeLight : t.themeSystem;
  const themeIcon = themeMode === "dark" ? "☼" : themeMode === "light" ? "☾" : "◐";
  const currentAudioUrl = useMemo(() => quranAudioUrl(reciter, surahNumber), [reciter, surahNumber]);
  const prayerToday = getPrayerDay(now);
  const nextPrayer = getNextPrayer(now, prayerToday);
  const selectedPrayers = getPrayerDay(selectedDate);
  const selectedIsToday = selectedDate.toDateString() === now.toDateString();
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
    if (API_BASE) {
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
    }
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
  }).format(selectedDate);
  const selectedDateLabel = new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Damascus",
  }).format(selectedDate);
  const selectedHijriDate = new Intl.DateTimeFormat(isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic", {
    dateStyle: "full", timeZone: "Asia/Damascus",
  }).format(selectedDate);

  function moveSelectedDate(days: number) {
    setSelectedDate((date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12));
  }

  function openCalendarPicker() {
    const date = selectedDate;
    setCalendarInput(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`);
    setShowCalendarPicker(true);
  }

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir={isArabic ? "rtl" : "ltr"}>
      <header className="public-header">
        <div className="brand brand-link" role="button" tabIndex={0} aria-label={t.title} onClick={goHome} onKeyDown={(event) => { if (event.key === "Enter") goHome(); }}><Image src="/logo.png" width={52} height={52} alt="" className="logo" /><div><strong>{t.title}</strong></div></div>
        <div className="public-actions">
          <button type="button" className="language-button" onClick={onToggleLocale}>{isArabic ? t.englishShort : t.arabicShort}</button>
          <a className="secondary-button public-download-link" href="/download">{t.downloadApp}</a>
          <button type="button" className="secondary-button" onClick={onLogin}>{t.loginToApp}</button>
        </div>
      </header>
      <section className="public-content">
        
        <nav className="public-tabs" aria-label={t.mainNavigation}>
          {(["overview", "quran", "settings"] as const).map((item) => (
            <button type="button" key={item} className={section === item ? "active" : ""} onClick={() => setSection(item)}>
              {item === "overview" ? t.overview : item === "quran" ? t.quran : t.settings}
            </button>
          ))}
        </nav>
        {message && <div className="notice" role="status">{message}<button type="button" onClick={() => setMessage("")}>×</button></div>}
        {section === "overview" && <>
          <section className="prayer-hero">
            <div className="hero-top"><span className="hero-location">◉ {t.location}</span>{installPromptAvailable && <button type="button" className="hero-install" onClick={onInstallPwa}>{t.installPwa}</button>}</div>
            <div className="hero-next">
              <div><small>{t.nextPrayer}</small><strong>{nextPrayer && labels[nextPrayer.key]}</strong></div>
              <b>{nextPrayer && formatTime(nextPrayer.time, locale)}</b>
            </div>
            <div className="hero-remaining"><span>{isArabic ? "الوقت المتبقي" : "Time remaining"}</span><b>{countdown}</b></div>
            <div className="prayer-grid">{(["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as PrayerKey[]).map((prayer) => (
              <div className={`prayer-tile ${selectedIsToday && nextPrayer?.key === prayer ? "next" : ""}`} key={prayer}>
                <span className="tile-label"><PrayerIcon id={prayer} />{labels[prayer]}</span>
                <b>{formatTime(selectedPrayers[prayer], locale)}</b>
              </div>
            ))}</div>
            <div className="hero-date">
              <button type="button" className="hero-step" aria-label={t.previousDay} onClick={() => moveSelectedDate(-1)}>‹</button>
              <button type="button" className="hero-date-label" onClick={openCalendarPicker}><strong>{selectedHijriDate}</strong><small>{selectedDateLabel}</small></button>
              <button type="button" className="hero-step" aria-label={t.nextDay} onClick={() => moveSelectedDate(1)}>›</button>
              {!selectedIsToday && <button type="button" className="hero-today" onClick={() => setSelectedDate(new Date())}>{t.today}</button>}
            </div>
          </section>
          <div className="home-shortcuts">
            <button type="button" onClick={() => setSection("quran")}><span>۞</span><strong>{t.quran}</strong><small>{t.quranSubtitle}</small></button>
            <button type="button" onClick={() => {
              try {
                const saved = localStorage.getItem("al-maher:quran:bookmark");
                const bookmark = saved ? JSON.parse(saved) as { surah?: number } : null;
                if (bookmark?.surah) selectSurah(bookmark.surah);
              } catch (error) { console.error("Could not restore Quran bookmark:", error); }
              setSection("quran");
            }}><span>❖</span><strong>{t.resumeReading}</strong><small>{t.lastQuranBookmark}</small></button>
          </div>
          <section className="wisdom-card">
            <div><p className="eyebrow">{t.dailyWisdom}</p><blockquote>{isArabic ? wisdom.ar : wisdom.en}</blockquote></div>
            <div className="wisdom-actions">
              <button type="button" className="secondary-button" onClick={() => void copyWisdom()}>{t.copyWisdom}</button>
              <button type="button" className="secondary-button" onClick={() => void shareWisdom()}>{t.shareWisdom}</button>
            </div>
          </section>
        </>}
        {section === "quran" && <>
          <div className="section-heading quran-heading"><div><h2>{t.quran}</h2><p className="muted">{t.quranSubtitle}</p></div></div>
            <div className="quran-layout">
            
            <article className="quran-reader">
              <div className="reader-toolbar"><button type="button" className="secondary-button" disabled={surahNumber <= 1} onClick={() => selectSurah(surahNumber - 1)}>›</button>
                  <button type="button" className="tools-chip" onClick={() => setToolsOpen(true)} aria-haspopup="dialog"><span>{isArabic ? QURAN_SURAHS[surahNumber - 1]?.arabicName : QURAN_SURAHS[surahNumber - 1]?.englishName}</span><small>{reciter.name}</small><i aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 6h10v2H4zm12 0h4v2h-4zM4 11h4v2H4zm6 0h10v2H10zM4 16h10v2H4zm12 0h4v2h-4zM14 4h2v6h-2zM8 9h2v6H8zm6 5h2v6h-2z"/></svg></i></button>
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
              {loadingSurah ? <div className="quran-loading">{t.loadingQuran}</div> : surah && <QuranReaderView surahNumber={surahNumber} surah={surah} fontSize={fontSize} isArabic={isArabic} idPrefix="public-ayah" onBookmark={(ayah) => { try { localStorage.setItem("al-maher:quran:bookmark", JSON.stringify({ surah: surahNumber, ayah })); } catch (error) { console.error(error); } }} onPlay={() => void playSurah()} />}
            </article>
          </div>
          <QuranToolsSheet open={toolsOpen} onClose={() => setToolsOpen(false)} isArabic={isArabic} surahNumber={surahNumber} onSurah={selectSurah} reciterId={reciterId} onReciter={setReciterId} fontSize={fontSize} onFontSize={setFontSize} downloaded={downloaded} onDownload={() => void downloadSurah()} />
            <audio ref={audioRef} preload="metadata" onEnded={() => setPlaying(false)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          <button type="button" className={`audio-fab ${playing ? "playing" : ""}`} aria-label={playing ? t.pause : t.play} title={playing ? t.pause : t.play} onClick={() => playing ? audioRef.current?.pause() : void playSurah()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z"} /></svg>
          </button>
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
      {showCalendarPicker && <div className="modal-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setShowCalendarPicker(false);
      }}>
        <section className="student-form date-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="date-picker-title">
          <h2 id="date-picker-title">{t.chooseDate}</h2>
          <p className="muted">{monthTitle}</p>
          <label>{t.calendarSelectedDay}<input type="date" value={calendarInput} onChange={(event) => setCalendarInput(event.target.value)} /></label>
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={() => setShowCalendarPicker(false)}>{t.cancel}</button>
            <button type="button" className="primary-button" disabled={!calendarInput} onClick={() => {
              const [year, month, day] = calendarInput.split("-").map(Number);
              setSelectedDate(new Date(year, month - 1, day, 12));
              setShowCalendarPicker(false);
            }}>{t.selectDate}</button>
          </div>
        </section>
      </div>}
      <footer className="public-footer"><Image src="/logo.png" width={40} height={40} alt="" /><div><strong>{t.mosque}</strong><small>{t.title}</small></div></footer>
    </main>
  );
}
