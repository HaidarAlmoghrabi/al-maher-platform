"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import arabicMessages from "../../../messages/ar.json";
import englishMessages from "../../../messages/en.json";

type Locale = "ar" | "en";
type Platform = "android" | "ios" | "other";
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const translations = { ar: arabicMessages, en: englishMessages } satisfies Record<Locale, Record<string, string>>;
const apkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL ?? "/downloads/app-release.apk";
const hasConfiguredApk = Boolean(process.env.NEXT_PUBLIC_ANDROID_APK_URL);

export default function DownloadPage() {
  const [locale, setLocale] = useState<Locale>("ar");
  const [platform, setPlatform] = useState<Platform>("other");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const t = translations[locale];

  useEffect(() => {
    const userAgent = navigator.userAgent;
    setPlatform(/android/i.test(userAgent)
      ? "android"
      : /iPhone|iPad|iPod/i.test(userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
        ? "ios"
        : "other");
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function installPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return (
    <main className={`download-shell ${locale === "en" ? "light" : ""}`} dir={locale === "ar" ? "rtl" : "ltr"}>
      <article className="download-card">
        <button type="button" className="language-button download-language" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>
          {locale === "ar" ? t.englishShort : t.arabicShort}
        </button>
        <Image src="/logo.png" width={110} height={110} alt={t.downloadPageTitle} className="download-logo" priority />
        <h1>{t.downloadPageTitle}</h1>
        <p>{t.downloadPageSubtitle}</p>
        <p>{t.downloadPageTitle} — {t.downloadPageSubtitle}</p>
        <div className="download-actions">
          {platform === "android" && <>
            <a className="primary-button" href={apkUrl} download>{t.downloadApk}</a>
            {!hasConfiguredApk && <p role="status">{t.apkNotConfigured}</p>}
          </>}
          {platform === "ios" && <section className="download-steps">
            <h2>{t.installIos}</h2>
            <p>{t.iosStepOne}</p>
            <p>{t.iosStepTwo}</p>
            <p>{t.iosStepThree}</p>
          </section>}
          {platform !== "ios" && <>
            <button type="button" className="secondary-button" onClick={() => void installPwa()}>{t.installPwa}</button>
            <p>{installPrompt ? t.installPwaHint : t.installHint}</p>
          </>}
        </div>
      </article>
    </main>
  );
}
