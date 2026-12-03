"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { QRCodeSVG } from "qrcode.react";
import arabicMessages from "../../messages/ar.json";
import englishMessages from "../../messages/en.json";
import { fetchSurah, QURAN_SURAHS, QuranSurah } from "./lib/quran";
import { getNextPrayer, getPrayerDay, PrayerKey } from "./lib/prayer";
import { formatAudioDuration, QURAN_RECITERS, quranAudioUrl } from "./lib/quran-audio";
import { PublicPortal } from "./public-portal";
import { OFFLINE_WISDOM } from "./lib/wisdom-fallback";

type Locale = "ar" | "en";
type SessionUser = {
  id: string;
  username: string;
  fullName: string;
  mosqueId?: string | null;
  role: "SUPER_ADMIN" | "SUPERVISOR" | "STUDENT";
  circleId: string | null;
  circle?: { id: string; nameAr: string; nameEn: string; supervisor?: { fullName: string } | null } | null;
  studentDashboard?: {
    attendance: { present: number; late: number; absent: number; recent: { status: string; sessionDate: string }[] };
    submissions: { id: string; status: string; feedback: string | null; submittedAt: string }[];
  };
};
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
type Student = { id: string; username: string; fullName: string; mosqueId?: string | null; role: string; isActive?: boolean; circleId?: string | null };
type Supervisor = Student & { circleId: string | null };
type Lesson = {
  id: string;
  titleAr: string;
  titleEn: string;
  weekOf: string | null;
  videoStorageKey?: string | null;
  progress?: { isCompleted: boolean; completedAt: string | null }[];
};
type LessonSubmission = {
  id: string;
  storageKey: string;
  submittedAt: string;
  student: { id: string; fullName: string; mosqueId?: string | null };
};
type LessonProgress = {
  id: string;
  isCompleted: boolean;
  completedAt: string | null;
  student: { id: string; fullName: string; mosqueId?: string | null };
};
type AttendanceEntry = { id: string; status: string; sessionDate: string; student: { fullName: string }; circle: Circle };
type Announcement = { id: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string };
type Page<T> = { items: T[]; total: number };
type Section = "overview" | "quran" | "students" | "lessons" | "attendance" | "announcements" | "organization";
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type StandaloneNavigator = Navigator & { standalone?: boolean };
declare global {
  interface Window {
    __deferredPrompt?: InstallPrompt;
  }
}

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

function getDayOfYear(date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((current - start) / 86_400_000);
}

function visibleTourTarget(name: string): Element {
  const targets = Array.from(document.querySelectorAll(`[data-tour="${name}"]`));
  const target = targets.find((element) => element.getClientRects().length > 0) ?? targets[0];
  if (!target && name === "practice") return visibleTourTarget("lessons");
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
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [attendanceStatuses, setAttendanceStatuses] = useState<Record<string, "PRESENT" | "ABSENT" | "LATE">>({});
  const [section, setSection] = useState<Section>("overview");
  const [organizationTab, setOrganizationTab] = useState<"levels" | "circles" | "supervisors" | "qr">("levels");
  const [qrUrl, setQrUrl] = useState("/download");
  const [loginMode, setLoginMode] = useState<"student" | "staff">("student");
  const [slowConnection, setSlowConnection] = useState(false);
  const [standaloneMode, setStandaloneMode] = useState<boolean | null>(null);
  const [continueInBrowser, setContinueInBrowser] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showStudentPassword, setShowStudentPassword] = useState(false);
  const [showSupervisorPassword, setShowSupervisorPassword] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [showCalendarPicker, setShowCalendarPicker] = useState(false);
  const [calendarInput, setCalendarInput] = useState("");
  const [quranSearch, setQuranSearch] = useState("");
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [quranFontSize, setQuranFontSize] = useState(30);
  const [quranSurah, setQuranSurah] = useState<QuranSurah | null>(null);
  const [quranLoading, setQuranLoading] = useState(false);
  const [quranError, setQuranError] = useState("");
  const [quranBookmark, setQuranBookmark] = useState<{ surah: number; ayah: number } | null>(null);
  const [quranReciterId, setQuranReciterId] = useState("afs");
  const [quranAudioTime, setQuranAudioTime] = useState(0);
  const [quranAudioDuration, setQuranAudioDuration] = useState(0);
  const [quranAudioPlaying, setQuranAudioPlaying] = useState(false);
  const [quranAudioVolume, setQuranAudioVolume] = useState(1);
  const [quranAudioDownloaded, setQuranAudioDownloaded] = useState(false);
  const [passwordUser, setPasswordUser] = useState<Student | Supervisor | null>(null);
  const [recordingLessonId, setRecordingLessonId] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordedAudio, setRecordedAudio] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState("");
  const [activeSubmissionLesson, setActiveSubmissionLesson] = useState<Lesson | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgress[]>([]);
  const [lessonSubmissions, setLessonSubmissions] = useState<LessonSubmission[]>([]);
  const [submissionAudioUrls, setSubmissionAudioUrls] = useState<Record<string, string>>({});
  const [lessonVideo, setLessonVideo] = useState<{ title: string; url: string } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const quranAudioRef = useRef<HTMLAudioElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const t = useMemo(() => translations[locale], [locale]);
  const quranReciter = QURAN_RECITERS.find((item) => item.id === quranReciterId) ?? QURAN_RECITERS[0];
  const quranAudioSource = quranAudioUrl(quranReciter, selectedSurah);

  const request = useCallback(async <T,>(
    path: string,
    init: RequestInit = {},
    suppliedToken?: string,
  ): Promise<T> => {
    let activeToken = suppliedToken ?? localStorage.getItem("al-maher-token") ?? "";
    const execute = async (accessToken: string) => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      const slowNotice = window.setTimeout(() => setSlowConnection(true), 3_000);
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
        window.clearTimeout(slowNotice);
        setSlowConnection(false);
      }
    };
    let response = await execute(activeToken);
    if (response.status === 401 && path !== "/auth/login" && path !== "/auth/refresh") {
      const refreshToken = localStorage.getItem("al-maher-refresh-token");
      if (refreshToken) {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 45_000);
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
      setUser(me);
      const [lessonPage, announcementPage] = await Promise.all([
        request<Page<Lesson>>("/lessons?limit=100", {}, accessToken),
        request<Page<Announcement>>("/announcements?limit=100", {}, accessToken),
      ]);
      setLessons(lessonPage.items);
      setAnnouncements(announcementPage.items);
      if (me.role !== "STUDENT") {
        const [userPage, circlePage, attendancePage, levelPage] = await Promise.all([
          request<Page<Student>>("/users?limit=100", {}, accessToken),
          request<Page<Circle>>("/circles?limit=100", {}, accessToken),
          request<Page<AttendanceEntry>>("/attendance?limit=100", {}, accessToken),
          request<Page<Level>>("/levels?limit=100", {}, accessToken),
        ]);
        setStudents(userPage.items.filter((item) => item.role === "STUDENT"));
        setSupervisors(userPage.items.filter((item): item is Supervisor => item.role === "SUPERVISOR"));
        setCircles(circlePage.items);
        setLevels(levelPage.items);
        setAttendance(attendancePage.items);
      } else {
        setStudents([]);
        setSupervisors([]);
        setCircles([]);
        setLevels([]);
        setAttendance([]);
      }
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
  }, [request, t.error]);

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
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as StandaloneNavigator).standalone === true;
    setStandaloneMode(standalone);
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const prompt = event as InstallPrompt;
      window.__deferredPrompt = prompt;
      setInstallPrompt(prompt);
    };
    const onPromptAvailable = () => {
      if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("al-maher-install-prompt", onPromptAvailable);
    if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("al-maher-install-prompt", onPromptAvailable);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (section !== "quran") return;
    setQuranLoading(true);
    setQuranError("");
    void fetchSurah(selectedSurah)
      .then(setQuranSurah)
      .catch((error: unknown) => setQuranError(error instanceof Error ? error.message : t.error))
      .finally(() => setQuranLoading(false));
  }, [section, selectedSurah, t.error]);

  useEffect(() => {
    setQuranAudioTime(0);
    setQuranAudioPlaying(false);
    if (typeof caches === "undefined") {
      setQuranAudioDownloaded(false);
      return;
    }
    void caches.open("al-maher-quran-v1")
      .then((cache) => cache.match(quranAudioSource))
      .then((response) => setQuranAudioDownloaded(Boolean(response)))
      .catch((error: unknown) => {
        console.error("Could not check offline Quran audio:", error);
        setQuranAudioDownloaded(false);
      });
  }, [quranAudioSource]);

  useEffect(() => {
    const saved = localStorage.getItem("al-maher-token");
    if (saved) {
      setToken(saved);
      void loadDashboard(saved);
    }
  }, [loadDashboard]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("al-maher:quran:bookmark");
      if (!saved) return;
      const value = JSON.parse(saved) as { surah?: number; ayah?: number };
      if (Number.isInteger(value.surah) && value.surah! >= 1 && value.surah! <= 114 &&
          Number.isInteger(value.ayah) && value.ayah! >= 1) {
        setQuranBookmark({ surah: value.surah!, ayah: value.ayah! });
      }
    } catch (error) {
      console.error("Could not restore Quran bookmark:", error);
      setNotice(t.error);
    }
  }, [t.error]);

  useEffect(() => {
    if (!user || localStorage.getItem(`al-maher.hasSeenTour.${user.id}`)) return;
    const timeout = window.setTimeout(startTour, 500);
    return () => window.clearTimeout(timeout);
  }, [startTour, user]);

  useEffect(() => () => {
    if (mediaRecorderRef.current?.state === "recording") mediaRecorderRef.current.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
  }, [recordedAudioUrl]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setLoginError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = loginMode === "student"
        ? await request<{ accessToken: string; refreshToken: string }>("/api/auth/student-login", {
            method: "POST",
            body: JSON.stringify({
              fullName: form.get("fullName"),
              mosqueId: form.get("mosqueId"),
            }),
          })
        : await request<{ accessToken: string; refreshToken: string }>("/auth/login", {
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
          mosqueId: form.get("mosqueId"),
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

  async function changeUserPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passwordUser) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await request(`/users/${passwordUser.id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password: form.get("password") }),
      });
      setPasswordUser(null);
      setNotice(t.passwordChanged);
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

  async function downloadQuranAudio() {
    try {
      const response = await fetch(quranAudioSource, { mode: "cors" });
      if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
      await (await caches.open("al-maher-quran-v1")).put(quranAudioSource, response.clone());
      setQuranAudioDownloaded(true);
    } catch (error) {
      console.error("Could not cache Quran audio:", error);
      setNotice(t.offlineDownloadFailed);
    }
  }

  function saveQuranBookmark(surah: number, ayah: number) {
    try {
      const bookmark = { surah, ayah };
      localStorage.setItem("al-maher:quran:bookmark", JSON.stringify(bookmark));
      setQuranBookmark(bookmark);
    } catch (error) {
      console.error("Could not save Quran bookmark:", error);
      setNotice(t.error);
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
    setAttendanceStatuses(Object.fromEntries(students.map((student) => [student.id, "PRESENT"])));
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
          status: attendanceStatuses[student.id] ?? "ABSENT",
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

  async function completeLesson(lesson: Lesson) {
    try {
      await request(`/lessons/${lesson.id}/complete`, { method: "POST" });
      setLessons((items) => items.map((item) => item.id === lesson.id
        ? { ...item, progress: [{ isCompleted: true, completedAt: new Date().toISOString() }] }
        : item));
      setNotice(t.lessonCompleted);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    }
  }

  async function startLessonRecording(lessonId: string) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice(t.recordingUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
        .find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      audioChunksRef.current = [];
      const oldUrl = recordedAudioUrl;
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      setRecordedAudio(null);
      setRecordedAudioUrl("");
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingStartedAtRef.current = Date.now();
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) audioChunksRef.current.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        if (blob.size > 5 * 1024 * 1024) {
          setNotice(t.recordingTooLarge);
          setRecording(false);
          setRecordingLessonId("");
          return;
        }
        setRecordedAudio(blob);
        setRecordedAudioUrl(URL.createObjectURL(blob));
        setRecording(false);
      });
      recorder.start();
      setRecordingLessonId(lessonId);
      setRecording(true);
      setNotice("");
    } catch (error) {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setNotice(error instanceof DOMException && error.name === "NotAllowedError"
        ? t.recordingPermission
        : error instanceof Error ? error.message : t.error);
    }
  }

  function stopLessonRecording() {
    const recorder = mediaRecorderRef.current;
    if (recorder?.state === "recording") recorder.stop();
  }

  async function submitLessonRecording() {
    const blob = recordedAudio;
    const lessonId = recordingLessonId;
    if (!blob || !lessonId) return;
    if (blob.size > 5 * 1024 * 1024) {
      setNotice(t.recordingTooLarge);
      return;
    }
    setBusy(true);
    try {
      const contentType = blob.type.startsWith("audio/") ? blob.type.split(";")[0] : "audio/webm";
      const signed = await request<{ key: string; url: string }>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({ contentType, contentLength: blob.size }),
      });
      const upload = await fetch(signed.url, { method: "PUT", headers: { "Content-Type": contentType }, body: blob });
      if (!upload.ok) throw new Error(`${t.uploadFailed} (${upload.status})`);
      await request(`/lessons/${lessonId}/audio`, {
        method: "POST",
        body: JSON.stringify({
          storageKey: signed.key,
          durationSeconds: Math.max(1, Math.round((Date.now() - recordingStartedAtRef.current) / 1000)),
        }),
      });
      setRecordedAudio(null);
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl("");
      setRecordingLessonId("");
      setNotice(t.success);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function openLessonSubmissions(lesson: Lesson) {
    setActiveSubmissionLesson(lesson);
    setBusy(true);
    try {
      const result = await request<{ progress: LessonProgress[]; submissions: LessonSubmission[] }>(`/lessons/${lesson.id}/submissions`);
      setLessonProgress(result.progress);
      setLessonSubmissions(result.submissions);
      setSubmissionAudioUrls({});
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  async function loadSubmissionAudio(submission: LessonSubmission) {
    try {
      const result = await request<{ url: string }>(`/media/submission-playback-url?submissionId=${encodeURIComponent(submission.id)}`);
      setSubmissionAudioUrls((urls) => ({ ...urls, [submission.id]: result.url }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    }
  }

  async function playLessonVideo(lesson: Lesson) {
    try {
      const result = await request<{ url: string }>(`/media/playback-url?lessonId=${encodeURIComponent(lesson.id)}`);
      setLessonVideo({ title: locale === "ar" ? lesson.titleAr : lesson.titleEn, url: result.url });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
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

  async function installPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    window.__deferredPrompt = undefined;
    setInstallPrompt(null);
  }

  async function copyDailyWisdom() {
    try {
      await navigator.clipboard.writeText(locale === "ar" ? currentWisdom.ar : currentWisdom.en);
      setNotice(t.success);
    } catch (error) {
      console.error("Wisdom copy failed:", error);
      setNotice(t.error);
    }
  }

  async function shareDailyWisdom() {
    const text = locale === "ar" ? currentWisdom.ar : currentWisdom.en;
    if (!navigator.share) {
      await copyDailyWisdom();
      return;
    }
    try {
      await navigator.share({ title: t.dailyWisdom, text });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Wisdom sharing failed:", error);
      setNotice(t.error);
    }
  }

  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", {
    weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Damascus",
  }).format(new Date());
  const selectedIsToday = calendarDate.toDateString() === now.toDateString();
  const hijriDate = new Intl.DateTimeFormat(locale === "ar" ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Damascus",
  }).format(calendarDate);
  const damascusPrayers = getPrayerDay(now);
  const nextPrayer = getNextPrayer(now, damascusPrayers);
  const selectedPrayers = getPrayerDay(calendarDate);
  const prayerEntries: { key: PrayerKey; label: string; time: Date }[] = [
    { key: "fajr", label: t.prayerFajr, time: selectedPrayers.fajr },
    { key: "sunrise", label: t.prayerSunrise, time: selectedPrayers.sunrise },
    { key: "dhuhr", label: t.prayerDhuhr, time: selectedPrayers.dhuhr },
    { key: "asr", label: t.prayerAsr, time: selectedPrayers.asr },
    { key: "maghrib", label: t.prayerMaghrib, time: selectedPrayers.maghrib },
    { key: "isha", label: t.prayerIsha, time: selectedPrayers.isha },
  ];
  const countdownSeconds = nextPrayer ? Math.max(0, Math.floor((nextPrayer.time.getTime() - now.getTime()) / 1000)) : 0;
  const countdown = `${Math.floor(countdownSeconds / 3600).toString().padStart(2, "0")}:${Math.floor((countdownSeconds % 3600) / 60).toString().padStart(2, "0")}:${(countdownSeconds % 60).toString().padStart(2, "0")}`;
  const currentWisdom = OFFLINE_WISDOM[(getDayOfYear(now) - 1) % OFFLINE_WISDOM.length];

  if (!user) {
    if (standaloneMode === null) {
      return <main className="shell dark auth-shell"><div className="splash-loader"><Image src="/logo.png" width={112} height={112} alt="" /></div></main>;
    }
    if (!standaloneMode && !continueInBrowser) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      return (
        <main className={dark ? "shell dark install-shell" : "shell light install-shell"} dir={locale === "ar" ? "rtl" : "ltr"}>
          <article className="install-card">
            <div className="install-orbit"><Image src="/logo.png" width={112} height={112} alt="" className="install-logo" priority /></div>
            <p className="install-eyebrow">{t.mosque}</p>
            <h1>{t.downloadPageTitle}</h1>
            <p className="install-description">{t.installWelcomeDescription}</p>
            {isIOS ? (
              <div className="ios-install-guide">
                <strong>{t.installIos}</strong><p>{t.iosStepOne}</p><p>{t.iosStepTwo}</p><p>{t.iosStepThree}</p>
              </div>
            ) : (
              <>
                <button className="primary-button install-button" onClick={() => void installPwa()} disabled={!installPrompt}>
                  {installPrompt ? t.installPwa : t.installHint}
                </button>
                {installPrompt && <p className="install-support">{t.installPwaHint}</p>}
              </>
            )}
            <button type="button" className="continue-browser" onClick={() => setContinueInBrowser(true)}>{t.continueInBrowser}</button>
            <div className="auth-controls">
              <button type="button" className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>{locale === "ar" ? t.englishShort : t.arabicShort}</button>
              <button type="button" className="icon-button" onClick={() => setDark(!dark)}>{dark ? "☼" : "☾"}</button>
            </div>
          </article>
        </main>
      );
    }
    if (!showLogin) {
      return <PublicPortal
        locale={locale}
        dark={dark}
        t={t}
        onLogin={() => setShowLogin(true)}
        onToggleLocale={() => setLocale((value) => value === "ar" ? "en" : "ar")}
        onToggleTheme={() => setDark((value) => !value)}
      />;
    }
    return (
      <main className={dark ? "shell dark auth-shell" : "shell light auth-shell"} dir={locale === "ar" ? "rtl" : "ltr"}>
        <form className="login-card" onSubmit={signIn}>
          <button type="button" className="continue-browser" onClick={() => setShowLogin(false)}>{t.showPublic}</button>
          <Image src="/logo.png" width={104} height={104} alt="" className="login-logo" priority />
          <h1>{t.login}</h1>
          <p>{t.mosque}</p>
          <div className="login-tabs" role="tablist">
            <button type="button" className={loginMode === "student" ? "active" : ""} onClick={() => setLoginMode("student")}>{t.studentLogin}</button>
            <button type="button" className={loginMode === "staff" ? "active" : ""} onClick={() => setLoginMode("staff")}>{t.staffLogin}</button>
          </div>
          {loginMode === "student" ? <>
            <label>{t.fullName}<input name="fullName" autoComplete="name" required minLength={2} /></label>
            <label>{t.mosqueId}<input name="mosqueId" inputMode="numeric" placeholder="1001" required minLength={1} /></label>
          </> : <>
            <label>{t.username}<input name="username" autoComplete="username" required minLength={3} /></label>
            <label>{t.password}<span className="password-field"><input name="password" type={showLoginPassword ? "text" : "password"} autoComplete="current-password" required /><button type="button" className="password-toggle" aria-label={showLoginPassword ? t.hidePassword : t.showPassword} onClick={() => setShowLoginPassword((value) => !value)}>{showLoginPassword ? "◉" : "◌"}</button></span></label>
          </>}
          {loginError && <p className="error-message" role="alert">{loginError}</p>}
          {slowConnection && <p className="slow-connection" role="status">{t.serverWaking}</p>}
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
    { id: "quran", label: t.quran },
    { id: "lessons", label: t.lessons },
    { id: "announcements", label: t.announcements },
    ...(user.role !== "STUDENT"
      ? [
          { id: "students" as const, label: t.students },
          { id: "attendance" as const, label: t.attendance },
        ]
      : []),
    ...(user.role === "SUPER_ADMIN" ? [{ id: "organization" as const, label: t.organization }] : []),
  ];
  const navIcons: Record<Section, string> = {
    overview: "⌂",
    quran: "۞",
    students: "♙",
    lessons: "▤",
    attendance: "✓",
    announcements: "◉",
    organization: "⚙",
  };
  const activeSectionLabel = nav.find((item) => item.id === section)?.label ?? t.overview;
  const roleLabel = user.role === "SUPER_ADMIN" ? t.admin : user.role === "SUPERVISOR" ? t.supervisor : t.roleStudent;

  return (
    <main className={dark ? "shell dark" : "shell light"} dir={locale === "ar" ? "rtl" : "ltr"}>
      <aside className="sidebar">
        <div className="brand"><Image src="/logo.png" width={52} height={52} alt="" className="logo" /><div><strong>{t.title}</strong><span>{t.mosque}</span></div></div>
        <nav aria-label={t.mainNavigation}>
          {nav.map((item) => <button data-tour={item.id === "lessons" ? "lessons" : item.id === "attendance" ? "practice" : item.id === "announcements" ? "announcements" : undefined} className={`nav-item ${section === item.id ? "active" : ""}`} key={item.id} onClick={() => setSection(item.id)}><span className="nav-icon">{navIcons[item.id]}</span>{item.label}</button>)}
        </nav>
        <button className="logout-button" onClick={() => void logout()}>{t.logout}</button>
        <div className="sidebar-footer">{t.mosque}</div>
      </aside>
      <section className="content">
        <header className="topbar">
          <div className="breadcrumbs">{t.subtitle} <span>·</span> {activeSectionLabel}</div>
          <div className="toolbar">
            <button className="icon-button" aria-label={t.toggleTheme} onClick={() => setDark(!dark)}>{dark ? "☼" : "☾"}</button>
            <button className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>{locale === "ar" ? t.englishShort : t.arabicShort}</button>
            <button type="button" className="icon-button" aria-label={t.replayTour} title={t.replayTour} onClick={startTour}>ⓘ</button>
            <div className="avatar">{user.fullName.slice(0, 1)}</div>
          </div>
        </header>
        <div className="page">
          <div className="welcome">
            <div><p className="eyebrow">{date} · {t.location}</p><h1>{t.greeting}</h1><p>{t.greetingText}</p></div>
            <div className="profile-chip"><div className="avatar">{user.fullName.slice(0, 1)}</div><div><strong>{user.fullName}</strong><small>{roleLabel}</small></div></div>
          </div>
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {loginError && <div className="error-message" role="alert">{loginError}</div>}
          {section === "overview" && <>
          <section className="calendar-card" data-tour="calendar" aria-label={date}>
            <div className="calendar-top"><span className="location">◉ {t.location}</span><span className="hijri">{hijriDate}</span></div>
            <div className="date-picker-row">
              <button type="button" className="date-step-button" aria-label={t.previousDay} onClick={() => setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth(), value.getDate() - 1, 12))}>‹</button>
              <button type="button" className="selected-date-button" onClick={() => {
                const value = calendarDate;
                setCalendarInput(`${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`);
                setShowCalendarPicker(true);
              }}>
                <span>{new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", { weekday: "long", timeZone: "Asia/Damascus" }).format(calendarDate)}</span>
                <strong>{new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Damascus" }).format(calendarDate)}</strong>
                <small>{t.chooseDate}</small>
              </button>
              <button type="button" className="date-step-button" aria-label={t.nextDay} onClick={() => setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth(), value.getDate() + 1, 12))}>›</button>
              {!selectedIsToday && <button type="button" className="today-button" onClick={() => setCalendarDate(new Date())}>{t.today}</button>}
            </div>
            <div className="calendar-main"><span className="next-prayer">{t.nextPrayer}: {nextPrayer && prayerEntries.find((entry) => entry.key === nextPrayer.key)?.label} <strong>{nextPrayer?.time.toLocaleTimeString(locale === "ar" ? "ar-SY-u-nu-latn" : "en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Damascus" })}</strong><b>{countdown}</b></span></div>
            <div className="prayer-strip">{prayerEntries.map((entry) => <div className={`prayer ${selectedIsToday && nextPrayer?.key === entry.key ? "next" : ""}`} key={entry.key}><span>{entry.label}</span><b>{entry.time.toLocaleTimeString(locale === "ar" ? "ar-SY-u-nu-latn" : "en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Damascus" })}</b></div>)}</div>
          </section>
          <section className="wisdom-card">
            <div><p className="eyebrow">{t.dailyWisdom}</p><blockquote>{locale === "ar" ? currentWisdom.ar : currentWisdom.en}</blockquote></div>
            <div className="wisdom-actions">
              <button type="button" className="secondary-button" onClick={() => void copyDailyWisdom()}>{t.copyWisdom}</button>
              <button type="button" className="secondary-button" onClick={() => void shareDailyWisdom()}>{t.shareWisdom}</button>
            </div>
          </section>
          {user.role === "STUDENT" && user.studentDashboard && <section className="student-dashboard section-enter">
            <article className="student-welcome-card">
              <div><p className="eyebrow">{t.studentWelcome}</p><h2>{user.fullName}</h2><small>{locale === "ar" ? user.circle?.nameAr : user.circle?.nameEn} · {t.supervisor}: {user.circle?.supervisor?.fullName ?? t.noSupervisor} · {t.mosqueId}: {user.mosqueId}</small></div>
              <span className="student-avatar">{user.fullName.slice(0, 1)}</span>
            </article>
            <div className="student-stats">
              <article><span>{t.present}</span><strong className="green-stat">{user.studentDashboard.attendance.present}</strong></article>
              <article><span>{t.late}</span><strong>{user.studentDashboard.attendance.late}</strong></article>
              <article><span>{t.absent}</span><strong>{user.studentDashboard.attendance.absent}</strong></article>
            </div>
            <article className="submission-history">
              <div className="section-heading"><h2>{t.recentSubmissions}</h2></div>
              {user.studentDashboard.submissions.length === 0 ? <p className="muted">{t.noSubmissions}</p> : user.studentDashboard.submissions.map((submission) => <div className="submission-row" key={submission.id}><span>{new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", { dateStyle: "medium" }).format(new Date(submission.submittedAt))}</span><strong>{submission.status}</strong><small>{submission.feedback ?? t.waitingReview}</small></div>)}
            </article>
            <button type="button" className="resume-quran-card" onClick={() => {
              setSection("quran");
              if (quranBookmark) setSelectedSurah(quranBookmark.surah);
            }}><span>۞</span><div><strong>{t.resumeReading}</strong><small>{quranBookmark
              ? `${locale === "ar" ? QURAN_SURAHS[quranBookmark.surah - 1]?.arabicName : QURAN_SURAHS[quranBookmark.surah - 1]?.englishName} · ${quranBookmark.ayah}`
              : t.lastQuranBookmark}</small></div>‹</button>
          </section>}
          <div className="section-heading"><h2>{t.overview}</h2><span className="muted">{t.subtitle}</span></div>
          <div className="stats">
            <article className="stat-card"><span className="stat-icon">♙</span><p>{t.totalStudents}</p><strong>{students.length}</strong><small>{t.activeAccounts}</small></article>
            <article className="stat-card"><span className="stat-icon">▤</span><p>{t.lesson}</p><strong className="stat-text">{lessons.length}</strong><small>{t.publishedLessons}</small></article>
            <article className="stat-card"><span className="stat-icon green">✓</span><p>{t.roleCard}</p><strong className="stat-text">{roleLabel}</strong><small>{t.scopedAccess}</small></article>
          </div>
          <div className="section-heading"><h2>{t.action}</h2></div>
          <div className="actions">
            {user.role !== "STUDENT" && <button className="action-card" onClick={() => setShowStudentForm(true)}><span>＋</span><strong>{t.addStudent}</strong><small>{t.createStudentAccount}</small></button>}
            {user.role !== "STUDENT" && <button className="action-card" onClick={() => { setSection("lessons"); setShowLessonForm(true); }}><span>▤</span><strong>{t.createLesson}</strong><small>{t.pageRange}</small></button>}
            {user.role === "SUPERVISOR" && <button className="action-card" onClick={() => void takeAttendance()} disabled={busy}><span>✓</span><strong>{t.takeAttendance}</strong><small>{t.recordCircleAttendance}</small></button>}
            {user.role === "SUPERVISOR" && <button className="action-card" onClick={() => void sendReminder()} disabled={busy}><span>◷</span><strong>{t.sendReminder}</strong><small>{t.notifyCircle}</small></button>}
          </div>
          </>}
          {section === "quran" && <section className="quran-section section-enter">
            <div className="section-heading quran-heading">
              <div><h2>{t.quran}</h2><p className="muted">{t.quranSubtitle}</p></div>
              <div className="font-controls">
                <button type="button" className="secondary-button" onClick={() => setQuranFontSize((value) => Math.max(22, value - 2))}>A−</button>
                <button type="button" className="secondary-button" onClick={() => setQuranFontSize((value) => Math.min(42, value + 2))}>A+</button>
              </div>
            </div>
            <div className="reciter-controls">
              <label>{t.quranReciter}<select value={quranReciterId} onChange={(event) => setQuranReciterId(event.target.value)}>{QURAN_RECITERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <button type="button" className="secondary-button" onClick={() => void downloadQuranAudio()}>{quranAudioDownloaded ? `✓ ${t.downloaded}` : t.downloadSurah}</button>
            </div>
            <div className="quran-layout">
              <aside className="surah-index">
                <input className="surah-search" value={quranSearch} onChange={(event) => setQuranSearch(event.target.value)} placeholder={t.searchSurah} />
                <div className="surah-list">
                  {QURAN_SURAHS.filter((surah) => `${surah.number} ${surah.arabicName} ${surah.englishName}`.toLowerCase().includes(quranSearch.toLowerCase())).map((surah) => <button type="button" className={`surah-item ${selectedSurah === surah.number ? "active" : ""}`} key={surah.number} onClick={() => setSelectedSurah(surah.number)}>
                    <span className="surah-number">{surah.number}</span>
                    <span><strong>{surah.arabicName}</strong><small>{surah.englishName} · {surah.ayahCount} {t.ayahs}</small></span>
                    <small>{surah.revelationType === "Meccan" ? t.meccan : t.medinan}</small>
                  </button>)}
                </div>
              </aside>
              <article className="quran-reader">
                <div className="reader-toolbar">
                  <button type="button" className="secondary-button" disabled={selectedSurah <= 1} onClick={() => setSelectedSurah((number) => number - 1)}>›</button>
                  <button type="button" className="resume-button" onClick={() => {
                    const saved = localStorage.getItem("al-maher:quran:bookmark");
                    if (saved) {
                      const bookmark = JSON.parse(saved) as { surah: number; ayah: number };
                      setQuranBookmark(bookmark);
                      setSelectedSurah(bookmark.surah);
                      window.setTimeout(() => document.getElementById(`ayah-${bookmark.ayah}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 350);
                    }
                  }}>{t.resumeReading}</button>
                  <button type="button" className="secondary-button" disabled={selectedSurah >= 114} onClick={() => setSelectedSurah((number) => number + 1)}>‹</button>
                </div>
                {quranLoading ? <div className="quran-loading">{t.loadingQuran}</div> : quranError ? <div className="error-message">{quranError}</div> : quranSurah && <div className="quran-ayahs" style={{ fontSize: `${quranFontSize}px` }}>
                  <div className="surah-title">سورة {QURAN_SURAHS[selectedSurah - 1]?.arabicName ?? quranSurah.name}</div>
                  {selectedSurah !== 9 && <div className="basmallah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>}
                  {quranSurah.ayahs.map((ayah) => <span id={`ayah-${ayah.numberInSurah}`} className="quran-ayah" key={ayah.number} onClick={() => saveQuranBookmark(selectedSurah, ayah.numberInSurah)}>{ayah.text} <b>{ayah.numberInSurah}</b></span>)}
                </div>}
              </article>
            </div>
            <audio
              ref={quranAudioRef}
              src={quranAudioSource}
              preload="metadata"
              hidden
              onTimeUpdate={(event) => setQuranAudioTime(event.currentTarget.currentTime)}
              onLoadedMetadata={(event) => setQuranAudioDuration(event.currentTarget.duration || 0)}
              onPlay={() => setQuranAudioPlaying(true)}
              onPause={() => setQuranAudioPlaying(false)}
              onEnded={() => setQuranAudioPlaying(false)}
            />
            <div className="sticky-audio-player">
              <strong>{quranReciter.name} · {quranSurah?.name ?? QURAN_SURAHS[selectedSurah - 1]?.arabicName}</strong>
              <div className="audio-controls">
                <button type="button" className="secondary-button" onClick={() => { if (quranAudioRef.current) quranAudioRef.current.currentTime = Math.max(0, quranAudioTime - 10); }}>−10</button>
                <button type="button" className="primary-button" onClick={() => {
                  if (quranAudioPlaying) quranAudioRef.current?.pause();
                  else void quranAudioRef.current?.play().catch((error: unknown) => setNotice(error instanceof Error ? error.message : t.error));
                }}>{quranAudioPlaying ? t.pause : t.play}</button>
                <button type="button" className="secondary-button" onClick={() => { if (quranAudioRef.current) quranAudioRef.current.currentTime = Math.min(quranAudioDuration, quranAudioTime + 10); }}>+10</button>
                <span>{formatAudioDuration(quranAudioTime)} / {Number.isFinite(quranAudioDuration) ? formatAudioDuration(quranAudioDuration) : "00:00"}</span>
              </div>
              <input aria-label={t.audioProgress} type="range" min="0" max={quranAudioDuration || 0} step="1" value={Math.min(quranAudioTime, quranAudioDuration || 0)} onChange={(event) => { if (quranAudioRef.current) quranAudioRef.current.currentTime = Number(event.target.value); }} />
              <label className="volume-control">{t.volume}<input aria-label={t.volume} type="range" min="0" max="1" step="0.05" value={quranAudioVolume} onChange={(event) => {
                const next = Number(event.target.value);
                setQuranAudioVolume(next);
                if (quranAudioRef.current) quranAudioRef.current.volume = next;
              }} /></label>
            </div>
          </section>}
          {section === "students" && <section className="data-section">
            <div className="section-heading"><h2>{t.students}</h2><button className="primary-button" onClick={() => setShowStudentForm(true)}>{t.addStudent}</button></div>
            {students.length === 0 ? <p className="muted">{t.noStudents}</p> : <div className="data-list">{students.map((student) => <article className="data-row" key={student.id}><div><strong>{student.fullName}</strong><small>{student.username} · {t.mosqueId}: {student.mosqueId ?? t.unassigned}</small></div><div className="row-actions"><button type="button" className="secondary-button" onClick={() => void navigator.clipboard.writeText(student.mosqueId ?? "")}>{t.copyMosqueId}</button><span>{student.isActive === false ? t.archived : t.active}</span>{user.role === "SUPER_ADMIN" && <button type="button" className="secondary-button" onClick={() => setPasswordUser(student)}>{t.changePassword}</button>}</div></article>)}</div>}
          </section>}
          {section === "lessons" && <section className="data-section">
            <div className="section-heading"><h2>{t.lessons}</h2>{user.role !== "STUDENT" && <button className="primary-button" onClick={() => setShowLessonForm(true)}>{t.createLesson}</button>}</div>
            {lessons.length === 0 ? <p className="muted">{t.noLessons}</p> : <div className="data-list">{lessons.map((lesson) => <article className="data-row lesson-row" key={lesson.id}>
              <div><strong>{locale === "ar" ? lesson.titleAr : lesson.titleEn}</strong><small>{lesson.weekOf ? `${t.weekOf}: ${lesson.weekOf.slice(0, 10)}` : t.announcements}</small></div>
              <div className="row-actions">
                {lesson.videoStorageKey && <button type="button" className="secondary-button" onClick={() => void playLessonVideo(lesson)}>{t.playLesson}</button>}
                {user.role === "STUDENT" ? <>
                  <button type="button" className={`secondary-button ${lesson.progress?.[0]?.isCompleted ? "completed-button" : ""}`} onClick={() => void completeLesson(lesson)} disabled={Boolean(lesson.progress?.[0]?.isCompleted)}>{lesson.progress?.[0]?.isCompleted ? `✓ ${t.completed}` : t.completeLesson}</button>
                  {recordingLessonId !== lesson.id
                    ? <button type="button" className="secondary-button" onClick={() => void startLessonRecording(lesson.id)}>{t.recordAudio} 🎙️</button>
                    : recording
                      ? <button type="button" className="secondary-button" onClick={stopLessonRecording}>{t.stopRecording}</button>
                      : recordedAudio && <button type="button" className="secondary-button" onClick={() => void submitLessonRecording()} disabled={busy}>{t.sendToSupervisor}</button>}
                </> : <button type="button" className="secondary-button" onClick={() => void openLessonSubmissions(lesson)}>{t.lessonSubmissions}</button>}
                <span>{t.published}</span>
              </div>
            </article>)}</div>}
            {recordedAudioUrl && <div className="recording-preview"><strong>{t.listenRecording}</strong><audio controls src={recordedAudioUrl} /></div>}
          </section>}
          {section === "attendance" && <section className="data-section">
            <div className="section-heading"><h2>{t.attendance}</h2>{user.role === "SUPERVISOR" && <button className="primary-button" onClick={() => void takeAttendance()}>{t.takeAttendance}</button>}</div>
            {attendance.length === 0 ? <p className="muted">{t.noAttendance}</p> : <div className="data-list">{attendance.map((item) => <article className="data-row" key={item.id}><div><strong>{item.student.fullName}</strong><small>{locale === "ar" ? item.circle.nameAr : item.circle.nameEn} · {item.sessionDate.slice(0, 10)}</small></div><span>{item.status}</span></article>)}</div>}
          </section>}
          {section === "announcements" && <section className="data-section">
            <div className="section-heading"><h2>{t.announcements}</h2>{user.role !== "STUDENT" && <button className="primary-button" onClick={() => setShowAnnouncementForm(true)}>{t.createAnnouncement}</button>}</div>
            {announcements.length === 0 ? <p className="muted">{t.noAnnouncements}</p> : <div className="data-list">{announcements.map((item) => <article className="data-row" key={item.id}><div><strong>{locale === "ar" ? item.titleAr : item.titleEn}</strong><small>{locale === "ar" ? item.bodyAr : item.bodyEn}</small></div></article>)}</div>}
          </section>}
          {showStudentForm && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={createStudent}>
            <h2>{t.addStudent}</h2>
            <label>{t.fullName}<input name="fullName" required /></label>
            <label>{t.username}<input name="username" required minLength={3} autoComplete="off" /></label>
            <label>{t.mosqueId}<input name="mosqueId" inputMode="numeric" placeholder={`${1001 + students.length}`} defaultValue={`${1001 + students.length}`} required /></label>
            <label>{t.password}<span className="password-field"><input name="password" type={showStudentPassword ? "text" : "password"} required minLength={10} autoComplete="new-password" /><button type="button" className="password-toggle" aria-label={showStudentPassword ? t.hidePassword : t.showPassword} onClick={() => setShowStudentPassword((value) => !value)}>{showStudentPassword ? "◉" : "◌"}</button></span></label>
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
            <div className="attendance-toolbar"><button type="button" className="secondary-button" onClick={() => setAttendanceStatuses(Object.fromEntries(students.map((student) => [student.id, "PRESENT"])))}>{t.markAllPresent}</button></div>
            <div className="attendance-list">{students.map((student) => <div className="attendance-row" key={student.id}>
              <span>{student.fullName}</span>
              <div className="attendance-statuses">
                {(["PRESENT", "ABSENT", "LATE"] as const).map((status) => <button type="button" key={status} className={`attendance-status ${attendanceStatuses[student.id] === status ? "active" : ""} ${status.toLowerCase()}`} onClick={() => setAttendanceStatuses((current) => ({ ...current, [student.id]: status }))}>{status === "PRESENT" ? t.present : status === "ABSENT" ? t.absent : t.late}</button>)}
              </div>
            </div>)}</div>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowAttendanceForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{busy ? t.loading : t.saveAllAttendance}</button></div>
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
              {supervisors.length === 0 ? <p className="muted">{t.noSupervisors}</p> : <div className="data-list">{supervisors.map((supervisor) => <article className="data-row" key={supervisor.id}><div><strong>{supervisor.fullName}</strong><small>{supervisor.username} · {circles.find((circle) => circle.supervisorId === supervisor.id)?.nameAr ?? t.unassigned}</small></div><div className="row-actions"><button type="button" className="secondary-button" onClick={() => setPasswordUser(supervisor)}>{t.changePassword}</button><button className="secondary-button" disabled={busy} onClick={() => void setOrganizationItemActive(`/users/${supervisor.id}/status`, supervisor.isActive === false)}>{supervisor.isActive === false ? t.activate : t.deactivate}</button></div></article>)}</div>}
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
            <label>{t.password}<span className="password-field"><input name="password" type={showSupervisorPassword ? "text" : "password"} required minLength={10} autoComplete="new-password" /><button type="button" className="password-toggle" aria-label={showSupervisorPassword ? t.hidePassword : t.showPassword} onClick={() => setShowSupervisorPassword((value) => !value)}>{showSupervisorPassword ? "◉" : "◌"}</button></span></label>
            <p className="muted">{t.supervisorCreatedHint}</p>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowSupervisorForm(false)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{t.save}</button></div>
          </form></div>}
          {passwordUser && <div className="modal-backdrop" role="presentation"><form className="student-form" onSubmit={changeUserPassword}>
            <h2>{t.changePassword}</h2>
            <p className="muted">{passwordUser.fullName} · {passwordUser.username}</p>
            <label>{t.newPassword}<span className="password-field"><input name="password" type="password" required minLength={10} autoComplete="new-password" /><button type="button" className="password-toggle" aria-label={t.showPassword} onClick={(event) => { const input = event.currentTarget.previousElementSibling as HTMLInputElement | null; if (input) input.type = input.type === "password" ? "text" : "password"; }}>{t.showPassword}</button></span></label>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setPasswordUser(null)}>{t.cancel}</button><button className="primary-button" disabled={busy}>{t.savePassword}</button></div>
          </form></div>}
          {activeSubmissionLesson && <div className="modal-backdrop" role="presentation"><section className="student-form submissions-modal">
            <h2>{t.lessonSubmissions} · {locale === "ar" ? activeSubmissionLesson.titleAr : activeSubmissionLesson.titleEn}</h2>
            <div className="data-list">
              {students.map((student) => {
                const progress = lessonProgress.find((item) => item.student.id === student.id);
                const audio = lessonSubmissions.find((item) => item.student.id === student.id);
                return <article className="data-row submission-review-row" key={student.id}>
                  <div><strong>{student.fullName}</strong><small>{progress?.isCompleted ? t.completed : t.notCompleted}</small></div>
                  {audio && (submissionAudioUrls[audio.id]
                    ? <audio controls src={submissionAudioUrls[audio.id]} />
                    : <button type="button" className="secondary-button" onClick={() => void loadSubmissionAudio(audio)}>{t.audioSubmission}</button>)}
                </article>;
              })}
              {students.length === 0 && <p className="muted">{t.noStudents}</p>}
              {students.length > 0 && lessonSubmissions.length === 0 && !lessonProgress.length && <p className="muted">{t.noSubmissionsForLesson}</p>}
            </div>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setActiveSubmissionLesson(null)}>{t.close}</button></div>
          </section></div>}
          {lessonVideo && <div className="modal-backdrop" role="presentation"><section className="student-form video-modal">
            <h2>{lessonVideo.title}</h2>
            <video controls autoPlay playsInline src={lessonVideo.url} />
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setLessonVideo(null)}>{t.closePlayer}</button></div>
          </section></div>}
          {showCalendarPicker && <div className="modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowCalendarPicker(false);
          }}>
            <section className="student-form date-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-date-picker-title">
              <h2 id="admin-date-picker-title">{t.chooseDate}</h2>
              <label>{t.date}<input type="date" value={calendarInput} onChange={(event) => setCalendarInput(event.target.value)} /></label>
              <div className="form-actions">
                <button type="button" className="secondary-button" onClick={() => setShowCalendarPicker(false)}>{t.cancel}</button>
                <button type="button" className="primary-button" disabled={!calendarInput} onClick={() => {
                  const [year, month, day] = calendarInput.split("-").map(Number);
                  setCalendarDate(new Date(year, month - 1, day, 12));
                  setShowCalendarPicker(false);
                }}>{t.selectDate}</button>
              </div>
            </section>
          </div>}
          {showMobileMore && <div className="mobile-more-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowMobileMore(false);
          }}>
            <nav className="mobile-more-menu" aria-label={t.more}>
              {nav.filter((item) => item.id !== "overview" && item.id !== "quran" && item.id !== "lessons").map((item) => <button type="button" className={`nav-item ${section === item.id ? "active" : ""}`} key={item.id} onClick={() => {
                setSection(item.id);
                setShowMobileMore(false);
              }}><span className="nav-icon">{navIcons[item.id]}</span>{item.label}</button>)}
              <button type="button" className="logout-button" onClick={() => void logout()}>{t.logout}</button>
            </nav>
          </div>}
          <div className="mobile-nav">
            {nav.filter((item) => item.id === "overview" || item.id === "quran" || item.id === "lessons").map((item) => <button type="button" data-tour={item.id === "lessons" ? "lessons" : undefined} aria-label={item.label} className={section === item.id ? "mobile-active" : ""} key={item.id} onClick={() => setSection(item.id)}>{navIcons[item.id]}</button>)}
            <button type="button" aria-label={t.more} aria-expanded={showMobileMore} className={showMobileMore ? "mobile-active" : ""} onClick={() => setShowMobileMore((value) => !value)}>⋯</button>
          </div>
        </div>
      </section>
    </main>
  );
}
