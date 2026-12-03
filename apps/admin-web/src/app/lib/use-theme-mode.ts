"use client";

import { useEffect, useState } from "react";

export type ThemeMode = "dark" | "light" | "system";

const STORAGE_KEY = "al-maher:theme-mode";

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "dark" || value === "light" || value === "system";
}

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("dark");
  const [systemDark, setSystemDark] = useState(true);

  useEffect(() => {
    const savedMode = window.localStorage.getItem(STORAGE_KEY);
    if (isThemeMode(savedMode)) setThemeModeState(savedMode);

    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(preference.matches);
    const updateSystemTheme = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    preference.addEventListener("change", updateSystemTheme);
    return () => preference.removeEventListener("change", updateSystemTheme);
  }, []);

  function setThemeMode(mode: ThemeMode) {
    setThemeModeState(mode);
    window.localStorage.setItem(STORAGE_KEY, mode);
  }

  function cycleThemeMode() {
    setThemeMode(themeMode === "dark" ? "light" : themeMode === "light" ? "system" : "dark");
  }

  return {
    themeMode,
    dark: themeMode === "dark" || (themeMode === "system" && systemDark),
    setThemeMode,
    cycleThemeMode,
  };
}
