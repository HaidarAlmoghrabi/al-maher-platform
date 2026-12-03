"use client";

import { useEffect, useState } from "react";
import { QURAN_SURAHS } from "./lib/quran";
import { QURAN_RECITERS } from "./lib/quran-audio";

type Props = {
  open: boolean;
  onClose: () => void;
  isArabic: boolean;
  surahNumber: number;
  onSurah: (number: number) => void;
  reciterId: string;
  onReciter: (id: string) => void;
  fontSize: number;
  onFontSize: (size: number) => void;
  downloaded: boolean;
  onDownload: () => void;
};

type Tab = "surah" | "reciter" | "display";

export function QuranToolsSheet({ open, onClose, isArabic, surahNumber, onSurah, reciterId, onReciter, fontSize, onFontSize, downloaded, onDownload }: Props) {
  const [tab, setTab] = useState<Tab>("surah");
  const [query, setQuery] = useState("");
  const L = isArabic
    ? { title: "أدوات القراءة", close: "إغلاق", surah: "السورة", reciter: "القارئ", display: "العرض والتنزيل", search: "ابحث عن سورة", font: "حجم الخط", download: "تنزيل السورة للاستماع بدون إنترنت", done: "تم التنزيل", ayahs: "آية" }
    : { title: "Reading tools", close: "Close", surah: "Surah", reciter: "Reciter", display: "Display & download", search: "Search surah", font: "Font size", download: "Download surah for offline listening", done: "Downloaded", ayahs: "ayahs" };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const needle = query.trim().toLowerCase();
  const surahs = QURAN_SURAHS.filter((s) => `${s.number} ${s.arabicName} ${s.englishName}`.toLowerCase().includes(needle));
  const tabs: [Tab, string][] = [["surah", L.surah], ["reciter", L.reciter], ["display", L.display]];

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={L.title} onClick={(event) => event.stopPropagation()}>
        <span className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h3>{L.title}</h3>
          <button type="button" className="sheet-close" aria-label={L.close} onClick={onClose}>✕</button>
        </header>
        <div className="sheet-tabs" role="tablist">
          {tabs.map(([id, label]) => <button type="button" role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} key={id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <div className="sheet-body">
          {tab === "surah" && <>
            <input className="surah-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={L.search} />
            <div className="sheet-surahs">
              {surahs.map((s) => (
                <button type="button" className={`sheet-surah ${s.number === surahNumber ? "active" : ""}`} key={s.number} onClick={() => { onSurah(s.number); onClose(); }}>
                  <span className="surah-number">{s.number}</span>
                  <span><strong>{isArabic ? s.arabicName : s.englishName}</strong><small>{s.ayahCount} {L.ayahs}</small></span>
                </button>
              ))}
            </div>
          </>}
          {tab === "reciter" && <div className="sheet-reciters">
            {QURAN_RECITERS.map((r) => (
              <button type="button" role="radio" aria-checked={r.id === reciterId} className={`sheet-reciter ${r.id === reciterId ? "active" : ""}`} key={r.id} onClick={() => onReciter(r.id)}>
                <span className="sheet-radio" aria-hidden="true" />{r.name}
              </button>
            ))}
          </div>}
          {tab === "display" && <div className="sheet-display">
            <div className="sheet-font">
              <div className="sheet-font-row"><strong>{L.font}</strong><span>{fontSize}</span></div>
              <div className="sheet-font-controls">
                <button type="button" aria-label="−" onClick={() => onFontSize(Math.max(22, fontSize - 2))}>A−</button>
                <input type="range" min={22} max={42} step={2} value={fontSize} onChange={(event) => onFontSize(Number(event.target.value))} aria-label={L.font} />
                <button type="button" aria-label="+" onClick={() => onFontSize(Math.min(42, fontSize + 2))}>A+</button>
              </div>
              <p className="sheet-preview" dir="rtl" style={{ fontSize: `${fontSize}px` }}>بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>
            </div>
            <button type="button" className="primary-button sheet-download" onClick={onDownload}>{downloaded ? `✓ ${L.done}` : `⬇ ${L.download}`}</button>
          </div>}
        </div>
      </section>
    </div>
  );
}
