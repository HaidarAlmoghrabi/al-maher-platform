"use client";

import { useState } from "react";
import { QURAN_SURAHS, type QuranSurah } from "./lib/quran";

const BASMALAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";
const digits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

type Props = {
  surahNumber: number;
  surah: QuranSurah;
  fontSize: number;
  isArabic: boolean;
  idPrefix: string;
  onBookmark: (ayah: number) => void;
  onPlay: () => void;
};

function cleanText(surahNumber: number, ayah: number, text: string) {
  const words = text.trim().split(" ");
  // the API prefixes ayah 1 of most surahs with the basmalah; it is shown separately
  return surahNumber !== 1 && ayah === 1 && words[0]?.startsWith("بِسْمِ") && words.length > 4 ? words.slice(4).join(" ") : text;
}

export function QuranReaderView({ surahNumber, surah, fontSize, isArabic, idPrefix, onBookmark, onPlay }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [done, setDone] = useState("");
  const meta = QURAN_SURAHS[surahNumber - 1];
  const name = meta?.arabicName ?? surah.name;
  const L = isArabic
    ? { order: "ترتيب", ayahs: "آيات", surah: "سورة", ayah: "الآية", bookmark: "حفظ العلامة", copy: "نسخ", share: "مشاركة", play: "استماع", ok: "تم" }
    : { order: "No.", ayahs: "Ayahs", surah: "Surah", ayah: "Ayah", bookmark: "Bookmark", copy: "Copy", share: "Share", play: "Listen", ok: "Done" };
  const current = surah.ayahs.find((a) => a.numberInSurah === selected);
  const currentText = current ? `${cleanText(surahNumber, current.numberInSurah, current.text)} ﴿${digits(current.numberInSurah)}﴾ — ${L.surah} ${name}` : "";

  function flash(key: string) { setDone(key); window.setTimeout(() => setDone(""), 1400); }
  async function copy() { try { await navigator.clipboard.writeText(currentText); flash("copy"); } catch (error) { console.error("copy failed:", error); } }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ text: currentText });
      else await navigator.clipboard.writeText(currentText);
      flash("share");
    } catch (error) { console.error("share failed:", error); }
  }

  return (
    <div className="mushaf-view">
      <header className="surah-banner">
        <div className="banner-badge"><small>{L.ayahs}</small><b>{meta?.ayahCount}</b></div>
        <h3>{isArabic ? `${L.surah} ${name}` : surah.englishName}</h3>
        <div className="banner-badge"><small>{L.order}</small><b>{surahNumber}</b></div>
      </header>
      {surahNumber !== 1 && surahNumber !== 9 && <p className="basmallah">{BASMALAH}</p>}
      <div className="mushaf" style={{ fontSize: `${fontSize}px` }}>
        {surah.ayahs.map((ayah) => (
          <span key={ayah.number}>
            <span id={`${idPrefix}-${ayah.numberInSurah}`} className={`mushaf-ayah ${selected === ayah.numberInSurah ? "selected" : ""}`} onClick={() => setSelected(selected === ayah.numberInSurah ? null : ayah.numberInSurah)}>
              {cleanText(surahNumber, ayah.numberInSurah, ayah.text)}
            </span>
            <span className="ayah-end" aria-label={`${L.ayah} ${ayah.numberInSurah}`}>{digits(ayah.numberInSurah)}</span>{" "}
          </span>
        ))}
      </div>
      {current && (
        <div className="ayah-actions" role="toolbar">
          <strong>{L.surah} {name} · {L.ayah} {digits(current.numberInSurah)}</strong>
          <div>
            <button type="button" onClick={() => { onBookmark(current.numberInSurah); flash("bm"); }}>{done === "bm" ? `✓ ${L.ok}` : L.bookmark}</button>
            <button type="button" onClick={() => void copy()}>{done === "copy" ? `✓ ${L.ok}` : L.copy}</button>
            <button type="button" onClick={() => void share()}>{done === "share" ? `✓ ${L.ok}` : L.share}</button>
            <button type="button" onClick={onPlay}>{L.play}</button>
          </div>
        </div>
      )}
    </div>
  );
}
