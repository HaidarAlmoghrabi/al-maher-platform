"use client";

import { useEffect, useRef } from "react";

/**
 * Android/browser back button:
 * - `handle()` returns true when it closed a layer or went up one level (sheet, section -> home).
 * - On the home screen the first back only shows `hint()`; a second back within 2.5s leaves the app.
 */
export function useBackNavigation(handle: () => boolean, hint: () => void) {
  const handleRef = useRef(handle);
  const hintRef = useRef(hint);
  useEffect(() => { handleRef.current = handle; hintRef.current = hint; });

  useEffect(() => {
    let armedUntil = 0;
    const guard = () => window.history.pushState({ alMaher: true }, "");
    guard();
    const onPop = () => {
      if (handleRef.current()) { guard(); return; }
      if (Date.now() < armedUntil) {
        window.removeEventListener("popstate", onPop);
        window.history.back();
        return;
      }
      armedUntil = Date.now() + 2500;
      hintRef.current();
      guard();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}
