"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import arabicMessages from "../../../messages/ar.json";
import englishMessages from "../../../messages/en.json";
import type { InstallPrompt } from "../lib/install-prompt";
import { useThemeMode } from "../lib/use-theme-mode";

type Locale = "ar" | "en";
type Platform = "android" | "ios" | "other";

const translations = { ar: arabicMessages, en: englishMessages } satisfies Record<Locale, Record<string, string>>;
const apkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim();

export default function DownloadPage() {
  const [locale, setLocale] = useState<Locale>("ar");
  const [platform, setPlatform] = useState<Platform>("other");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [message, setMessage] = useState("");
  const { dark, themeMode, cycleThemeMode } = useThemeMode();
  const t = translations[locale];
  const themeTitle = themeMode === "dark" ? t.themeDark : themeMode === "light" ? t.themeLight : t.themeSystem;

  useEffect(() => {
    const userAgent = navigator.userAgent;
    setDownloadUrl(`${window.location.origin}/download`);
    setPlatform(/android/i.test(userAgent)
      ? "android"
      : /iPhone|iPad|iPod/i.test(userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
        ? "ios"
        : "other");

    const onPromptAvailable = () => {
      if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    };
    window.addEventListener("al-maher-install-prompt", onPromptAvailable);
    onPromptAvailable();
    return () => window.removeEventListener("al-maher-install-prompt", onPromptAvailable);
  }, []);

  async function installPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      window.__deferredPrompt = undefined;
      setInstallPrompt(null);
    } catch (error) {
      console.error("Could not open the PWA installation prompt:", error);
      setMessage(t.installError);
    }
  }

  async function copyDownloadLink() {
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setMessage(t.downloadLinkCopied);
    } catch (error) {
      console.error("Could not copy the download link:", error);
      setMessage(t.downloadLinkCopyFailed);
    }
  }

  async function shareDownloadLink() {
    if (!navigator.share) {
      await copyDownloadLink();
      return;
    }
    try {
      await navigator.share({ title: t.downloadPageTitle, text: t.downloadPageSubtitle, url: downloadUrl });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Could not share the download link:", error);
      setMessage(t.shareError);
    }
  }

  return (
    <main className={`download-shell ${dark ? "dark" : "light"}`} dir={locale === "ar" ? "rtl" : "ltr"}>
      <article className="download-card">
        <div className="download-controls">
          <button type="button" className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>
            {locale === "ar" ? t.englishShort : t.arabicShort}
          </button>
          <button type="button" className="icon-button" aria-label={themeTitle} title={themeTitle} onClick={cycleThemeMode}>
            {dark ? "☼" : themeMode === "light" ? "☾" : "◐"}
          </button>
        </div>
        <Image src="/logo.png" width={110} height={110} alt={t.downloadPageTitle} className="download-logo" priority />
        <h1>{t.downloadPageTitle}</h1>
        <p>{t.downloadPageSubtitle}</p>
        <div className="download-actions">
          {platform === "android" && (apkUrl
            ? <a className="primary-button" href={apkUrl} download>{t.downloadApk}</a>
            : <p role="status">{t.apkNotConfigured}</p>)}
          {platform === "ios" && <section className="download-steps">
            <h2>{t.installIos}</h2>
            <p>{t.iosStepOne}</p>
            <p>{t.iosStepTwo}</p>
            <p>{t.iosStepThree}</p>
          </section>}
          {platform !== "ios" && <>
            <button type="button" className="secondary-button" onClick={() => void installPwa()} disabled={!installPrompt}>{t.installPwa}</button>
            <p>{installPrompt ? t.installPwaHint : t.installHint}</p>
          </>}
        </div>
        <section className="download-qr-card" aria-labelledby="download-qr-title">
          <h2 id="download-qr-title">{t.downloadQr}</h2>
          <p>{t.downloadQrHint}</p>
          {downloadUrl && <div className="download-qr-frame">
            <QRCodeSVG value={downloadUrl} size={208} level="M" includeMargin bgColor="#FBF8EE" fgColor="#062820" aria-label={t.downloadQr} />
          </div>}
          {downloadUrl && <code className="download-url">{downloadUrl}</code>}
          <div className="download-share-actions">
            <button type="button" className="secondary-button" onClick={() => void copyDownloadLink()} disabled={!downloadUrl}>{t.copyDownloadLink}</button>
            <button type="button" className="secondary-button" onClick={() => void shareDownloadLink()} disabled={!downloadUrl}>{t.shareDownloadLink}</button>
          </div>
        </section>
        {message && <p className="download-message" role="status">{message}</p>}
      </article>
    </main>
  );
}
