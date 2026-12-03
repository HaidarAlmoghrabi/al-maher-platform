"use client";

export type ThemeMode = "dark" | "light" | "system";

/** The app uses a single light theme: the device's day/night setting never changes it. */
export function useThemeMode() {
  return {
    themeMode: "light" as ThemeMode,
    dark: false,
    setThemeMode: (mode: ThemeMode) => { void mode; },
    cycleThemeMode: () => {},
  };
}
