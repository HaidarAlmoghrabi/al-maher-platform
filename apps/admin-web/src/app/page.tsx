"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { QRCodeSVG } from "qrcode.react";
import arabicMessages from "../../messages/ar.json";
import englishMessages from "../../messages/en.json";

type Locale = "ar" | "en";
type SessionUser = { id: string; username: string; fullName: string; role: "SUPER_ADMIN" | "SUPERVISOR" | "STUDENT"; circleId: string | null };
type Level = { id: string; nameAr: string; nameEn: string; sortOrder: number; isActive: boolean };
type Circle = {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  levelId: string;
  level?: Pick<Level, "id" | "nameAr" | "nameEn">;
  supervisorId?: string | null;
  supervisor?: { id: string; fullName: string } | null;
  isActive?: boolean;
  _count?: { students: number };
};
type Student = { id: string; username: string; fullName: string; role: string; isActive?: boolean; circleId?: string | null };
type Supervisor = Student & { circleId: string | null };
type Lesson = { id: string; titleAr: string; titleEn: string; weekOf: string | null };
type AttendanceEntry = { id: string; status: string; sessionDate: string; student: { fullName: string }; circle: Circle };
type Announcement = { id: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string };
type Page<T> = { items: T[]; total: number };
type Section = "overview" | "students" | "lessons" | "attendance" | "announcements" | "organization";

const translations = {
  ar: arabicMessages,
  en: englishMessages,
} satisfies Record<Locale, Record<string, string>>;

const apiBase = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function visibleTourTarget(name: string): Element {
  const targets = Array.from(document.querySelectorAll(`[data-tour="${name}"]`));
  const target = targets.find((element) => element.getClientRects().length > 0) ?? targets[0];
  if (!target) throw new Error(`Tour target "${name}" was not found`);
  return target;
}

export default function Home() {
  const [locale, setLocale] = useState<Locale>("ar");
  const [dark, setDark] = useState(true);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loginError, setLoginError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [showLessonForm, setShowLessonForm] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [showAttendanceForm, setShowAttendanceForm] = useState(false);
  const [showLevelForm, setShowLevelForm] = useState(false);
  const [showCircleForm, setShowCircleForm] = useState(false);
  const [showSupervisorForm, setShowSupervisorForm] = useState(false);
  const [presentStudentIds, setPresentStudentIds] = useState<Set<string>>(new Set());
  const [section, setSection] = useState<Section>("overview");
  const [organizationTab, setOrganizationTab] = useState<"levels" | "circles" | "supervisors" | "qr">("levels");
  const [qrUrl, setQrUrl] = useState("/download");
  const t = useMemo(() => translations[locale], [locale]);

  const request = useCallback(async <T,>(
    path: string,
    init: RequestInit = {},
    suppliedToken?: string,
  ): Promise<T> => {
    let activeToken = suppliedToken ?? localStorage.getItem("al-maher-token") ?? "";
    const execute = async (accessToken: string) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        return await fetch(`${apiBase}${path}`, {
          ...init,
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            ...init.headers,
          },
        });
      } finally {
        window.clearTimeout(timeout);
      }
    };
    let response = await execute(activeToken);
    if (response.status === 401 && path !== "/auth/login" && path !== "/auth/refresh") {
      const refreshToken = localStorage.getItem("al-maher-refresh-token");
      if (refreshToken) {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15_000);
        let refreshed: Response;
        try {
          refreshed = await fetch(`${apiBase}/auth/refresh`, {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken }),
          });
        } finally {
          window.clearTimeout(timeout);
        }
        if (refreshed.ok) {
          const pair = await refreshed.json() as { accessToken: string; refreshToken: string };
          activeToken = pair.accessToken;
          localStorage.setItem("al-maher-token", pair.accessToken);
          localStorage.setItem("al-maher-refresh-token", pair.refreshToken);
          setToken(pair.accessToken);
          response = await execute(activeToken);
        }
      }
    }
    const body = await response.json().catch(() => ({})) as { error?: string } & T;
    if (!response.ok) throw new Error(body.error ?? `${t.error} (${response.status})`);
    return body as T;
  }, [t.error]);

  const loadDashboard = useCallback(async (accessToken: string) => {
    setBusy(true);
    try {
      setToken(accessToken);
      const me = await request<SessionUser>("/me", {}, accessToken);
      if (me.role === "STUDENT") throw new Error(t.studentDashboardDenied);
      const [userPage, lessonPage, circlePage, attendancePage, announcementPage, levelPage] = await Promise.all([
        request<Page<Student>>("/users?limit=100", {}, accessToken),
        request<Page<Lesson>>("/lessons?limit=100", {}, accessToken),
        request<Page<Circle>>("/circles?limit=100", {}, accessToken),
        request<Page<AttendanceEntry>>("/attendance?limit=100", {}, accessToken),
        request<Page<Announcement>>("/announcements?limit=100", {}, accessToken),
        request<Page<Level>>("/levels?limit=100", {}, accessToken),
      ]);
      setUser(me);
      setStudents(userPage.items.filter((item) => item.role === "STUDENT"));
      setSupervisors(userPage.items.filter((item): item is Supervisor => item.role === "SUPERVISOR"));
      setLessons(lessonPage.items);
      setCircles(circlePage.items);
      setLevels(levelPage.items);
      setAttendance(attendancePage.items);
      setAnnouncements(announcementPage.items);
      setLoginError("");
    } catch (error) {
      localStorage.removeItem("al-maher-token");
      localStorage.removeItem("al-maher-refresh-token");
      setToken("");
      setUser(null);
      setLoginError(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }, [request, t.error, t.studentDashboardDenied]);

  const startTour = useCallback(() => {
    if (!user) return;
    setSection("overview");
    const tour = driver({
      showProgress: true,
      overlayColor: "#121212",
      onDestroyed: () => localStorage.setItem(`al-maher.hasSeenTour.${user.id}`, "true"),
      steps: [
        { element: () => visibleTourTarget("calendar"), popover: { title: t.tourCalendarTitle, description: t.tourCalendarDescription, side: "bottom" } },
        { element: () => visibleTourTarget("lessons"), popover: { title: t.tourLessonsTitle, description: t.tourLessonsDescription, side: "bottom" } },
        { element: () => visibleTourTarget("practice"), popover: { title: t.tourPracticeTitle, description: t.tourPracticeDescription, side: "bottom" } },
        { element: () => visibleTourTarget("announcements"), popover: { title: t.tourAnnouncementsTitle, description: t.tourAnnouncementsDescription, side: "bottom" } },
      ],
    });
    window.setTimeout(() => tour.drive(), 250);
  }, [user, t]);

  useEffect(() => {
    setQrUrl(`${window.location.origin}/download`);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("al-maher-token");
    if (saved) {
      setToken(saved);
      void loadDashboard(saved);
    }
  }, [loadDashboard]);

  useEffect(() => {
    if (!user || localStorage.getItem(`al-maher.hasSeenTour.${user.id}`)) return;
    const timeout = window.setTimeout(startTour, 500);
    return () => window.clearTimeout(timeout);
  }, [startTour, user]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setLoginError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await request<{ accessToken: string; refreshToken: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      localStorage.setItem("al-maher-token", result.accessToken);
      localStorage.setItem("al-maher-refresh-token", result.refreshToken);
      setToken(result.accessToken);
      await loadDashboard(result.accessToken);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setLoginError(t.networkTimeout);
      } else if (error instanceof TypeError) {
        setLoginError(t.networkError);
      } else {
        setLoginError(error instanceof Error ? error.message : t.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function createStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await request("/users", {
        method: "POST",
        body: JSON.stringify({
          username: form.get("username"),
          fullName: form.get("fullName"),
          password: form.get("password"),
          ...(user?.role === "SUPER_ADMIN" ? { circleId: form.get("circleId") } : {}),
        }),
      });
      setShowStudentForm(false);
      setNotice(t.success);
      if (token) await loadDashboard(token);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function createLevel(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      try {
        await request("/levels", {
          method: "POST",
          body: JSON.stringify({
            nameAr: form.get("nameAr"),
            nameEn: form.get("nameEn"),
            sortOrder: Number(form.get("sortOrder") || 0),
          }),
        });
        setShowLevelForm(false);
        setNotice(t.success);
        if (token) await loadDashboard(token);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : t.error);
      } finally {
        setBusy(false);
      }
  }

  async function createSupervisor(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      try {
        await request("/users", {
          method: "POST",
          body: JSON.stringify({
            username: form.get("username"),
            fullName: form.get("fullName"),
            password: form.get("password"),
            role: "SUPERVISOR",
          }),
        });
        setShowSupervisorForm(false);
        setNotice(t.supervisorCreatedHint);
        if (token) await loadDashboard(token);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : t.error);
      } finally {
        setBusy(false);
      }
  }

  async function createCircle(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      try {
        const supervisorId = form.get("supervisorId");
        await request("/circles", {
          method: "POST",
          body: JSON.stringify({
            levelId: form.get("levelId"),
            slug: form.get("slug"),
            nameAr: form.get("nameAr"),
            nameEn: form.get("nameEn"),
            ...(supervisorId ? { supervisorId } : {}),
          }),
        });
        setShowCircleForm(false);
        setNotice(t.success);
        if (token) await loadDashboard(token);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : t.error);
      } finally {
        setBusy(false);
      }
  }

  async function setOrganizationItemActive(
      path: string,
      isActive: boolean,
    ) {
      setBusy(true);
      try {
        await request(path, { method: "PATCH", body: JSON.stringify({ isActive }) });
        setNotice(t.success);
        if (token) await loadDashboard(token);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : t.error);
      } finally {
        setBusy(false);
      }
  }

  async function downloadQr(format: "svg" | "png") {
      const svg = document.querySelector<SVGSVGElement>("#download-qr-code");
      if (!svg) {
        setNotice(t.qrUnavailable);
        return;
      }
      try {
        const svgText = new XMLSerializer().serializeToString(svg);
        if (format === "svg") {
          saveFile(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), "al-maher-download.svg");
          return;
        }
        const image = new window.Image();
        const imageUrl = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));
        try {
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error(t.qrUnavailable));
            image.src = imageUrl;
          });
          const canvas = document.createElement("canvas");
          canvas.width = 768;
          canvas.height = 768;
          const context = canvas.getContext("2d");
          if (!context) throw new Error(t.qrUnavailable);
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((result) => result ? resolve(result) : reject(new Error(t.qrUnavailable)), "image/png");
          });
          saveFile(blob, "al-maher-download.png");
        } finally {
          URL.revokeObjectURL(imageUrl);
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : t.qrUnavailable);
    }
  }

  async function takeAttendance() {
    if (!user?.circleId) {
      setNotice(t.noCircle);
      return;
    }
    if (!students.length) {
      setNotice(t.noStudents);
      return;
    }
    setPresentStudentIds(new Set());
    setShowAttendanceForm(true);
  }

  async function createLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const file = form.get("videoFile");
      let videoStorageKey: string | undefined;
      if (file instanceof File && file.size > 0) {
        if (file.type !== "video/mp4" || file.size > 500 * 1024 * 1024) {
          throw new Error(t.videoValidation);
        }
        const signed = await request<{ key: string; url: string }>("/uploads/presign", {
          method: "POST",
          body: JSON.stringify({ contentType: file.type, contentLength: file.size }),
        });
        const upload = await fetch(signed.url, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        });
        if (!upload.ok) throw new Error(`${t.uploadFailed} (${upload.status})`);
        videoStorageKey = signed.key;
      }
      await request("/lessons", {
        method: "POST",
        body: JSON.stringify({
          type: "WEEKLY",
          audience: "CIRCLE",
          status: "PUBLISHED",
          titleAr: form.get("titleAr"),
          titleEn: form.get("titleEn"),
          weekOf: form.get("weekOf"),
          quranStartPage: Number(form.get("quranStartPage")),
          quranEndPage: Number(form.get("quranEndPage")),
          ...(videoStorageKey ? { videoStorageKey } : {}),
          ...(user?.role === "SUPER_ADMIN" ? { circleId: form.get("circleId") } : {}),
        }),
      });
      setShowLessonForm(false);
      setNotice(t.success);
      if (token) await loadDashboard(token);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function createAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await request("/announcements", {
        method: "POST",
        body: JSON.stringify({
          audience: user?.role === "SUPER_ADMIN" ? "ALL_STUDENTS" : "CIRCLE",
          titleAr: form.get("titleAr"),
          titleEn: form.get("titleEn"),
          bodyAr: form.get("bodyAr"),
          bodyEn: form.get("bodyEn"),
          ...(user?.role === "SUPER_ADMIN" ? {} : { circleId: user?.circleId }),
        }),
      });
      setShowAnnouncementForm(false);
      setNotice(t.success);
      if (token) await loadDashboard(token);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function submitAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user?.circleId) return;
    setBusy(true);
    try {
      const sessionDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Damascus" }).format(new Date());
      await Promise.all(students.map((student) => request("/attendance", {
        method: "POST",
        body: JSON.stringify({
          circleId: user.circleId,
          studentId: student.id,
          sessionDate,
          status: presentStudentIds.has(student.id) ? "PRESENT" : "ABSENT",
        }),
      })));
      setShowAttendanceForm(false);
      setNotice(t.success);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function sendReminder() {
    setBusy(true);
    try {
      const result = await request<{ sent: number }>("/notifications/remind-thursday", { method: "POST" });
      setNotice(`${t.success}: ${result.sent}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    const refreshToken = localStorage.getItem("al-maher-refresh-token");
    try {
      if (refreshToken) {
        await request("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      localStorage.removeItem("al-maher-token");
      localStorage.removeItem("al-maher-refresh-token");
      setToken("");
      setUser(null);
    }
  }

  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", {
    weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Damascus",
  }).format(new Date());
  const weekday = new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", {
    weekday: "long", timeZone: "Asia/Damascus",
  }).format(new Date());
  const hijriYear = new Intl.DateTimeFormat(t.hijriCalendar, {
    year: "numeric", timeZone: "Asia/Damascus",
  }).format(new Date());
  const prayerNames = [t.prayerFajr, t.prayerSunrise, t.prayerDhuhr, t.prayerAsr, t.prayerMaghrib, t.prayerIsha];

  if (!user) {
    return (
      <main className={dark ? "shell dark auth-shell" : "shell light auth-shell"} dir={locale === "ar" ? "rtl" : "ltr"}>
        <form className="login-card" onSubmit={signIn}>
          <Image src="/logo.png" width={104} height={104} alt="" className="login-logo" priority />
          <h1>{t.login}</h1>
          <p>{t.mosque}</p>
          <label>{t.username}<input name="username" autoComplete="username" required minLength={3} /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <p className="error-message" role="alert">{loginError}</p>}
          <button className="primary-button" disabled={busy}>{busy ? t.loading : t.signIn}</button>
          <div className="auth-controls">
            <button type="button" className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>{locale === "ar" ? t.englishShort : t.arabicShort}</button>
            <button type="button" className="icon-button" onClick={() => setDark(!dark)}>{dark ? "☼" : "☾"}</button>
          </div>
        </form>
      </main>
    );
  }

  const nav: { id: Section; label: string }[] = [
    { id: "overview", label: t.overview },
    { id: "students", label: t.students },
    { id: "lessons", label: t.lessons },
    { id: "attendance", label: t.attendance },
    { id: "announcements", label: t.announcements },
    ...(user.role === "SUPER_ADMIN" ? [{ id: "organization" as const, label: t.organization }] : []),
  ];
  const activeSectionLabel = nav.find((item) => item.id === section)?.label ?? t.overview;

  return (
    <main className={dark ? "shell dark" : "shell light"} dir={locale === "ar" ? "rtl" : "ltr"}>
      <aside className="sidebar">
        <div className="brand"><Image src="/logo.png" width={52} height={52} alt="" className="logo" /><div><strong>{t.title}</strong><span>{t.mosque}</span></div></div>
        <nav aria-label={t.mainNavigation}>
          {nav.map((item, index) => <button data-tour={item.id === "lessons" ? "lessons" : item.id === "attendance" ? "practice" : item.id === "announcements" ? "announcements" : undefined} className={`nav-item ${section === item.id ? "active" : ""}`} key={item.id} onClick={() => setSection(item.id)}><span className="nav-icon">{["⌂", "♙", "▤", "✓", "◉", "⚙"][index]}</span>{item.label}</button>)}
        </nav>
        <button className="logout-button" onClick={() => void logout()}>{t.logout}</button>
        <div className="sidebar-footer">{t.mosque}</div>
      </aside>
      <section className="content">
        <header className="topbar">
          <div className="breadcrumbs">{t.subtitle} <span>·</span> {activeSectionLabel}</div>
          <div className="toolbar">
            <button className="icon-button" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? "☼" : "☾"}</button>
            <button className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>{locale === "ar" ? t.englishShort : t.arabicShort}</button>
            <button type="button" className="icon-button" aria-label={t.replayTour} title={t.replayTour} onClick={startTour}>ⓘ</button>
            <div className="avatar">{user.fullName.slice(0, 1)}</div>
          </div>
        </header>
        <div className="page">
          <div className="welcome">
            <div><p className="eyebrow">{date} · {t.location}</p><h1>{t.greeting}</h1><p>{t.greetingText}</p></div>
            <div className="profile-chip"><div className="avatar">{user.fullName.slice(0, 1)}</div><div><strong>{user.fullName}</strong><small>{user.role === "SUPER_ADMIN" ? t.admin : t.supervisor}</small></div></div>
          </div>
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {loginError && <div className="error-message" role="alert">{loginError}</div>}
          {section === "overview" && <>
          <section className="calendar-card" data-tour="calendar" aria-label={date}>
            <div className="calendar-top"><span className="location">◉ {t.location}</span><span className="hijri">{hijriYear} {t.hijriSuffix}</span></div>
            <div className="calendar-main"><span className="ornament">{weekday || t.friday}</span><strong>{date}</strong><span className="next-prayer">{t.nextPrayerInfo}</span></div>
            <div className="prayer-strip">{prayerNames.map((name) => <div className="prayer" key={name}><span>{name}</span><b>—:—</b></div>)}</div>
          </section>
          <div className="section-heading"><h2>{t.overview}</h2><span className="muted">{t.subtitle}</span></div>
          <div className="stats">
            <article className="stat-card"><span className="stat-icon">♙</span><p>{t.totalStudents}</p><strong>{students.length}</strong><small>{t.activeAccounts}</small></article>
            <article className="stat-card"><span className="stat-icon">▤</span><p>{t.lesson}</p><strong className="stat-text">{lessons.length}</strong><small>{t.publishedLessons}</small></article>
            <article className="stat-card"><span className="stat-icon green">✓</span><p>{t.roleCard}</p><strong className="stat-text">{user.role === "SUPER_ADMIN" ? t.admin : t.supervisor}</strong><small>{t.scopedAccess}</small></article>
          </div>
          <div className="section-heading"><h2>{t.action}</h2></div>
          <div className="actions">
            <button className="action-card" onClick={() => setShowStudentForm(true)}><span>＋</span><strong>{t.addStudent}</strong><small>{t.createStudentAccount}</small></button>
            <button className="action-card" onClick={() => { setSection("lessons"); setShowLessonForm(true); }}><span>▤</span><strong>{t.createLesson}</strong><small>{t.pageRange}</small></button>
            {user.role === "SUPERVISOR" && <button className="action-card" onClick={() => void takeAttendance()} disabled={busy}><span>✓</span><strong>{t.takeAttendance}</strong><small>{t.recordCircleAttendance}</small></button>}
            {user.role === "SUPERVISOR" && <button className="action-card" onClick={() => void sendReminder()} disabled={busy}><span>◷</span><strong>{t.sendReminder}</strong><small>{t.notifyCircle}</small></button>}
          </div>
          </>}
          {section === "students" && <section className="data-section">
            <div className="section-heading"><h2>{t.students}</h2><button className="primary-button" onClick={() => setShowStudentForm(true)}>{t.addStudent}</button></div>
            {students.length === 0 ? <p className="muted">{t.noStudents}</p> : <div className="data-list">{students.map((student) => <article className="data-row" key={student.id}><div><strong>{student.fullName}</strong><small>{student.username}</small></div><span>{student.isActive === false ? t.archived : t.active}</span></article>)}</div>}
          </section>}
          {section === "lessons" && <section className="data-section">
            <div className="section-heading"><h2>{t.lessons}</h2><button className="primary-button" onClick={() => setShowLessonForm(true)}>{t.createLesson}</button></div>
            {lessons.length === 0 ? <p className="muted">{t.noLessons}</p> : <div className="data-list">{lessons.map((lesson) => <article className="data-row" key={lesson.id}><div><strong>{locale === "ar" ? lesson.titleAr : lesson.titleEn}</strong><small>{lesson.weekOf ? `${t.weekOf}: ${lesson.weekOf.slice(0, 10)}` : t.announcements}</small></div><span>{t.published}</span></article>)}</div>}
          </section>}
          {section === "attendance" && <section className="data-section">
            <div className="section-heading"><h2>{t.attendance}</h2>{user.role === "SUPERVISOR" && <button className="primary-button" onClick={() => void takeAttendance()}>{t.takeAttendance}</button>}</div>
            {attendance.length === 0 ? <p className="muted">{t.noAttendance}</p> : <div className="data-list">{attendance.map((item) => <article className="data-row" key={item.id}><div><strong>{item.student.fullName}</strong><small>{locale === "ar" ? item.circle.nameAr : item.circle.nameEn} · {item.sessionDate.slice(0, 10)}</small></div><span>{item.status}</span></article>)}</div>}
          </section>}
          {section === "announcements" && <section className="data-section">
            <div className="section-heading"><h2>{t.announcements}</h2><button className="primary-button" onClick={() => setShowAnnouncementForm(true)}>{t.createAnnouncement}</button></div>
            {announcements.length === 0 ? <p className="muted">{t.noAnnouncements}</p> : <div className="data-list">{announcements.map((item) => <article className="data-row" key={item.id}><div><strong>{locale === "ar" ? item.titleAr : item.titleEn}</strong><small>{locale === "ar" ? item.bodyAr : item.bodyEn}</small></div></article>)}</div>}
          </section>}
          {showStudentForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createStudent}>
            <h2>{t.addStudent}</h2>
            <label>{t.fullName}<input name="fullName" required /></label>
            <label>{t.username}<input name="username" required minLength={3} autoComplete="off" /></label>
            <label>{t.password}<input name="password" type="password" required minLength={10} autoComplete="new-password" /></label>
            {user.role === "SUPER_ADMIN" && <label>{t.selectCircle}<select name="circleId" required>{circles.map((circle) => <option value={circle.id} key={circle.id}>{locale === "ar" ? circle.nameAr : circle.nameEn}</option>)}</select></label>}
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowStudentForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{busy ? t.loading : t.save}</button></div>
          </form></div>}
          {showLessonForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createLesson}>
            <h2>{t.createLesson}</h2>
            <label>{t.titleArabic}<input name="titleAr" required /></label>
            <label>{t.titleEnglish}<input name="titleEn" required /></label>
            <label>{t.weekOf}<input name="weekOf" type="date" required /></label>
            <div className="form-grid">
              <label>{t.quranStartPage}<input name="quranStartPage" type="number" min="1" max="604" required /></label>
              <label>{t.quranEndPage}<input name="quranEndPage" type="number" min="1" max="604" required /></label>
            </div>
            {user.role === "SUPER_ADMIN" && <label>{t.selectCircle}<select name="circleId" required>{circles.map((circle) => <option value={circle.id} key={circle.id}>{locale === "ar" ? circle.nameAr : circle.nameEn}</option>)}</select></label>}
            <label>{t.videoFile}<input name="videoFile" type="file" accept="video/mp4" /></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowLessonForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{busy ? t.loading : t.create}</button></div>
          </form></div>}
          {showAnnouncementForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createAnnouncement}>
            <h2>{t.createAnnouncement}</h2>
            <label>{t.titleArabic}<input name="titleAr" required /></label>
            <label>{t.titleEnglish}<input name="titleEn" required /></label>
            <label>{t.bodyArabic}<textarea name="bodyAr" rows={3} required /></label>
            <label>{t.bodyEnglish}<textarea name="bodyEn" rows={3} required /></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowAnnouncementForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{busy ? t.loading : t.create}</button></div>
          </form></div>}
          {showAttendanceForm && <div className="modal-backdrop" role="presentation"><form className="student-form attendance-form" onSubmit={submitAttendance}>
            <h2>{t.takeAttendance}</h2>
            <p className="muted">{t.attendanceInstruction}</p>
            <div className="attendance-list">{students.map((student) => <label className="attendance-row" key={student.id}>
              <span>{student.fullName}</span>
              <input type="checkbox" checked={presentStudentIds.has(student.id)} onChange={(event) => {
                setPresentStudentIds((current) => {
                  const next = new Set(current);
                  if (event.target.checked) next.add(student.id); else next.delete(student.id);
                  return next;
                });
              }} />
            </label>)}</div>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowAttendanceForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{busy ? t.loading : t.save}</button></div>
          </form></div>}
          {section === "organization" && user.role === "SUPER_ADMIN" && <section className="data-section organization-section">
            <div className="section-heading"><h2>{t.organization}</h2></div>
            <div className="organization-tabs" role="tablist">
              {(["levels", "circles", "supervisors", "qr"] as const).map((tab) => <button type="button" role="tab" aria-selected={organizationTab === tab} className={`secondary-button ${organizationTab === tab ? "tab-active" : ""}`} key={tab} onClick={() => setOrganizationTab(tab)}>{t[tab === "qr" ? "downloadQr" : tab]}</button>)}
            </div>
            {organizationTab === "levels" && <>
              <div className="section-heading"><h2>{t.levels}</h2><button className="primary-button" onClick={() => setShowLevelForm(true)}>{t.createLevel}</button></div>
              {levels.length === 0 ? <p className="muted">{t.noLevels}</p> : <div className="data-list">{levels.map((level) => <article className="data-row" key={level.id}><div><strong>{locale === "ar" ? level.nameAr : level.nameEn}</strong><small>{level.nameAr} · {level.nameEn}</small></div><button className="secondary-button" disabled={busy} onClick={() => void setOrganizationItemActive(`/levels/${level.id}`, !level.isActive)}>{level.isActive ? t.deactivate : t.activate}</button></article>)}</div>}
            </>}
            {organizationTab === "circles" && <>
              <div className="section-heading"><h2>{t.circles}</h2><button className="primary-button" disabled={!levels.some((level) => level.isActive)} onClick={() => setShowCircleForm(true)}>{t.createCircle}</button></div>
              {circles.length === 0 ? <p className="muted">{t.noCircles}</p> : <div className="data-list">{circles.map((circle) => <article className="data-row" key={circle.id}><div><strong>{locale === "ar" ? circle.nameAr : circle.nameEn}</strong><small>{circle.level ? (locale === "ar" ? circle.level.nameAr : circle.level.nameEn) : circle.slug} · {circle.supervisor?.fullName ?? t.noSupervisor} · {circle._count?.students ?? 0} {t.students}</small></div><button className="secondary-button" disabled={busy} onClick={() => void setOrganizationItemActive(`/circles/${circle.id}`, !circle.isActive)}>{circle.isActive === false ? t.activate : t.deactivate}</button></article>)}</div>}
            </>}
            {organizationTab === "supervisors" && <>
              <div className="section-heading"><h2>{t.supervisors}</h2><button className="primary-button" onClick={() => setShowSupervisorForm(true)}>{t.createSupervisor}</button></div>
              {supervisors.length === 0 ? <p className="muted">{t.noSupervisors}</p> : <div className="data-list">{supervisors.map((supervisor) => <article className="data-row" key={supervisor.id}><div><strong>{supervisor.fullName}</strong><small>{supervisor.username} · {circles.find((circle) => circle.supervisorId === supervisor.id)?.nameAr ?? t.unassigned}</small></div><button className="secondary-button" disabled={busy} onClick={() => void setOrganizationItemActive(`/users/${supervisor.id}/status`, supervisor.isActive === false)}>{supervisor.isActive === false ? t.activate : t.deactivate}</button></article>)}</div>}
            </>}
            {organizationTab === "qr" && <article className="qr-card" id="tour-download-qr">
              <div><h3>{t.downloadTitle}</h3><p className="muted">{t.downloadHint}</p><code>{qrUrl}</code></div>
              <div className="qr-preview"><QRCodeSVG id="download-qr-code" value={qrUrl} size={220} level="H" includeMargin /></div>
              <div className="form-actions"><button className="secondary-button" onClick={() => void downloadQr("svg")}>{t.downloadSvg}</button><button className="primary-button" onClick={() => void downloadQr("png")}>{t.downloadPng}</button></div>
            </article>}
          </section>}
          {showLevelForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createLevel}>
            <h2>{t.createLevel}</h2>
            <label>{t.levelNameAr}<input name="nameAr" required /></label>
            <label>{t.levelNameEn}<input name="nameEn" required /></label>
            <label>{t.sortOrder}<input name="sortOrder" type="number" min="0" defaultValue="0" /></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowLevelForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{t.create}</button></div>
          </form></div>}
          {showCircleForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createCircle}>
            <h2>{t.createCircle}</h2>
            <label>{t.circleNameAr}<input name="nameAr" required /></label>
            <label>{t.circleNameEn}<input name="nameEn" required /></label>
            <label>{t.circleSlug}<input name="slug" required minLength={2} pattern="[a-z0-9-]+" /></label>
            <label>{t.selectLevel}<select name="levelId" required>{levels.filter((level) => level.isActive).map((level) => <option value={level.id} key={level.id}>{locale === "ar" ? level.nameAr : level.nameEn}</option>)}</select></label>
            <label>{t.selectSupervisor}<select name="supervisorId"><option value="">{t.unassigned}</option>{supervisors.filter((supervisor) => supervisor.isActive !== false && !circles.some((circle) => circle.supervisorId === supervisor.id)).map((supervisor) => <option value={supervisor.id} key={supervisor.id}>{supervisor.fullName} · {supervisor.username}</option>)}</select></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowCircleForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{t.create}</button></div>
          </form></div>}
          {showSupervisorForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createSupervisor}>
            <h2>{t.createSupervisor}</h2>
            <label>{t.fullName}<input name="fullName" required /></label>
            <label>{t.username}<input name="username" required minLength={3} autoComplete="off" /></label>
            <label>{t.password}<input name="password" type="password" required minLength={10} autoComplete="new-password" /></label>
            <p className="muted">{t.supervisorCreatedHint}</p>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowSupervisorForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{t.save}</button></div>
          </form></div>}
          <div className="mobile-nav">{nav.map((item, index) => <button type="button" data-tour={item.id === "lessons" ? "lessons" : item.id === "attendance" ? "practice" : item.id === "announcements" ? "announcements" : undefined} aria-label={item.label} className={section === item.id ? "mobile-active" : ""} key={item.id} onClick={() => setSection(item.id)}>{["⌂", "♙", "▤", "✓", "◉", "⚙"][index]}</button>)}</div>
        </div>
      </section>
    </main>
  );
}
