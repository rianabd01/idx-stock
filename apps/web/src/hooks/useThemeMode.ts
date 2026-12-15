"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const THEME_STORAGE_KEY = "idx-stock:theme-mode";

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("light");
  const [systemIsDark, setSystemIsDark] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  // Read saved preference on client mount
  useEffect(() => {
    setIsMounted(true);
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemIsDark(mediaQuery.matches);

    const savedMode = window.localStorage.getItem(
      THEME_STORAGE_KEY,
    ) as ThemeMode | null;

    if (
      savedMode &&
      (savedMode === "light" || savedMode === "dark" || savedMode === "system")
    ) {
      setThemeModeState(savedMode);
    } else {
      // Default to "light"
      setThemeModeState("light");
    }

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const setThemeMode = useCallback((newMode: ThemeMode) => {
    setThemeModeState(newMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, newMode);
    } catch {
      // Ignore local storage error
    }
  }, []);

  const resolvedTheme: ResolvedTheme =
    themeMode === "system"
      ? systemIsDark
        ? "dark"
        : "light"
      : themeMode === "dark"
        ? "dark"
        : "light";

  // Update HTML class
  useEffect(() => {
    if (!isMounted) {
      return;
    }
    if (resolvedTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [resolvedTheme, isMounted]);

  return {
    themeMode,
    resolvedTheme,
    setThemeMode,
    isMounted,
  };
}
