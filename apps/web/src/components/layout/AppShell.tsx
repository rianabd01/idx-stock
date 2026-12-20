"use client";

import {
  Check,
  KeyRound,
  Laptop,
  LogIn,
  LogOut,
  Moon,
  Settings,
  Sun,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { AuthUser } from "@/hooks/useAuth";
import type { ThemeMode } from "@/hooks/useThemeMode";
import { useI18n } from "@/i18n/I18nProvider";
import { alternateLocale, languageNames, paths } from "@/lib/locales";

export type NavTabId = "home" | "news" | "issuers" | "network";

interface AppShellProps {
  activeTab: NavTabId;
  isCheckingSession: boolean;
  languageHref: string;
  onChangeTab: (tab: NavTabId) => void;
  selectedTickerForNetwork: string | null;
  theme: "dark" | "light";
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  user: AuthUser | null;
  onOpenLogin: () => void;
  onOpenSetPassword?: () => void;
  onOpenChangePassword?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  isCheckingSession,
  languageHref,
  onChangeTab,
  selectedTickerForNetwork,
  theme,
  themeMode,
  onChangeThemeMode,
  user,
  onOpenLogin,
  onOpenSetPassword = () => {},
  onOpenChangePassword = () => {},
  onLogout,
  children,
}: AppShellProps) {
  const { locale, m } = useI18n();
  const homePath = paths.home[locale];
  const alternate = alternateLocale(locale);
  const isDark = theme === "dark";
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  // Close settings on outside click or escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        settingsRef.current &&
        !settingsRef.current.contains(e.target as Node)
      ) {
        setIsSettingsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSettingsOpen(false);
      }
    };

    if (isSettingsOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSettingsOpen]);

  const shellBg = isDark
    ? "bg-stone-950 text-stone-100"
    : "bg-white text-stone-900";

  const headerBorder = isDark
    ? "border-stone-800/80 bg-stone-950/90 text-stone-100"
    : "border-stone-200/90 bg-white/95 text-stone-900 shadow-2xs";

  const popoverBg = isDark
    ? "border-stone-800 bg-stone-950 text-stone-100 shadow-xl"
    : "border-stone-200 bg-white text-stone-900 shadow-xl";

  const itemHover = isDark
    ? "hover:bg-stone-900 text-stone-300 hover:text-stone-100"
    : "hover:bg-stone-50 text-stone-700 hover:text-stone-950";

  const itemActive = isDark
    ? "bg-stone-900/80 text-red-400 font-bold"
    : "bg-red-50 text-red-950 font-bold";

  const subTextColor = isDark ? "text-stone-400" : "text-stone-500";
  const dividerBorder = isDark ? "border-stone-800/80" : "border-stone-200";

  return (
    <div
      className={`flex min-h-screen w-full max-w-full flex-col overflow-x-hidden font-sans ${shellBg}`}
    >
      {/* Top Header - Mobile & Tablet Optimized */}
      <header
        className={`sticky top-0 z-30 flex h-13 w-full items-center justify-between border-b px-4 sm:px-6 md:px-8 backdrop-blur-md transition-colors ${headerBorder}`}
      >
        {/* Brand (Click to Homepage) */}
        <Link
          href={homePath}
          onNavigate={(event) => {
            event.preventDefault();
            onChangeTab("home");
          }}
          className="flex items-center gap-0.5 sm:gap-1 cursor-pointer text-left shrink-0"
        >
          <span className="font-bold text-xs tracking-wider uppercase text-red-500">
            IDX
          </span>
          <span className="font-bold text-xs sm:text-sm tracking-tight truncate">
            Stock Watch
          </span>
        </Link>

        {/* Center: Minimalist Text Navigation with horizontal scroll on mobile */}
        <nav
          aria-label={m.shell.navigation}
          className="flex items-center gap-3.5 sm:gap-6 text-xs font-medium overflow-x-auto no-scrollbar mx-2"
        >
          <Link
            href={homePath}
            onNavigate={(event) => {
              event.preventDefault();
              onChangeTab("home");
            }}
            aria-current={activeTab === "home" ? "page" : undefined}
            className={`relative py-3.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === "home"
                ? isDark
                  ? "font-bold text-stone-100 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-red-500"
                  : "font-bold text-stone-950 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.shell.home}
          </Link>

          <Link
            href={`${homePath}?tab=news`}
            prefetch={false}
            onNavigate={(event) => {
              event.preventDefault();
              onChangeTab("news");
            }}
            aria-current={activeTab === "news" ? "page" : undefined}
            className={`relative py-3.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === "news"
                ? isDark
                  ? "font-bold text-stone-100 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-red-500"
                  : "font-bold text-stone-950 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.shell.news}
          </Link>

          <Link
            href={`${homePath}?tab=issuers`}
            prefetch={false}
            onNavigate={(event) => {
              event.preventDefault();
              onChangeTab("issuers");
            }}
            aria-current={activeTab === "issuers" ? "page" : undefined}
            className={`relative py-3.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === "issuers"
                ? isDark
                  ? "font-bold text-stone-100 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-red-500"
                  : "font-bold text-stone-950 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.shell.issuers}
          </Link>

          <Link
            href={`${homePath}?tab=network`}
            prefetch={false}
            onNavigate={(event) => {
              event.preventDefault();
              onChangeTab("network");
            }}
            aria-current={activeTab === "network" ? "page" : undefined}
            className={`relative flex items-center gap-1 py-3.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === "network"
                ? isDark
                  ? "font-bold text-stone-100 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-red-500"
                  : "font-bold text-stone-950 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            <span>{m.shell.graph}</span>
            {selectedTickerForNetwork && (
              <span className="text-[10px] font-bold text-red-500 hidden sm:inline">
                ({selectedTickerForNetwork})
              </span>
            )}
          </Link>
        </nav>

        {/* Right: Settings Popover Menu */}
        <div className="relative shrink-0" ref={settingsRef}>
          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            title={m.shell.settings}
            aria-label={m.shell.openSettings}
            aria-expanded={isSettingsOpen}
            className={`flex items-center gap-1.5 p-2 transition-colors cursor-pointer ${
              isDark
                ? "text-stone-400 hover:text-stone-100"
                : "text-stone-500 hover:text-stone-900"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>

          {/* Settings Dropdown Popover */}
          {isSettingsOpen && (
            <div
              className={`absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-1.5rem)] border p-3.5 z-50 transition-all ${popoverBg}`}
            >
              <div className="flex flex-col gap-3">
                {/* 1. SECTION: AKUN / LOGIN / LOGOUT */}
                <div className="flex flex-col gap-2">
                  <span
                    className={`text-[10px] uppercase font-bold tracking-wider ${subTextColor}`}
                  >
                    {m.shell.account}
                  </span>

                  {isCheckingSession ? (
                    <output className={`text-xs ${subTextColor}`}>
                      {m.common.checkingSession}
                    </output>
                  ) : user ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold overflow-hidden shrink-0 ${
                            isDark
                              ? "border-stone-700 bg-stone-900 text-red-400"
                              : "border-stone-300 bg-stone-100 text-stone-800"
                          }`}
                        >
                          {user.avatarUrl ? (
                            // biome-ignore lint/performance/noImgElement: dynamic user avatar URL from Google/external
                            <img
                              src={user.avatarUrl}
                              alt={user.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <UserIcon className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="flex flex-col truncate">
                          <span className="text-xs font-bold leading-tight truncate">
                            {user.name}
                          </span>
                          <span
                            className={`text-[10px] leading-tight truncate ${subTextColor}`}
                          >
                            {user.email}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 pt-1">
                        {!user.hasPassword ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIsSettingsOpen(false);
                              onOpenSetPassword();
                            }}
                            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                              isDark
                                ? "border-stone-800 bg-stone-900/60 text-stone-300 hover:text-red-400"
                                : "border-stone-200 bg-stone-50 text-stone-700 hover:text-stone-950 hover:bg-stone-100"
                            }`}
                          >
                            <KeyRound className="h-3 w-3 text-red-500" />
                            <span>{m.shell.setPassword}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setIsSettingsOpen(false);
                              onOpenChangePassword();
                            }}
                            className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                              isDark
                                ? "border-stone-800 bg-stone-900/60 text-stone-300 hover:text-red-400"
                                : "border-stone-200 bg-stone-50 text-stone-700 hover:text-stone-950 hover:bg-stone-100"
                            }`}
                          >
                            <KeyRound className="h-3 w-3 text-red-500" />
                            <span>{m.shell.changePassword}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onLogout();
                            setIsSettingsOpen(false);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium transition-colors cursor-pointer border ${
                            isDark
                              ? "border-stone-800 bg-stone-900/60 text-red-400 hover:bg-stone-900 hover:text-red-300"
                              : "border-stone-200 bg-stone-50 text-red-600 hover:bg-red-50"
                          }`}
                        >
                          <LogOut className="h-3 w-3" />
                          <span>{m.shell.signOut}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        onOpenLogin();
                      }}
                      className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        isDark
                          ? "bg-red-600 text-white hover:bg-red-500"
                          : "bg-red-600 text-white hover:bg-red-700"
                      }`}
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>{m.common.signIn}</span>
                    </button>
                  )}
                </div>

                {/* Divider */}
                <div className={`border-t ${dividerBorder}`} />

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={subTextColor}>{m.shell.language}</span>
                  <Link
                    href={languageHref}
                    hrefLang={alternate}
                    lang={alternate}
                    prefetch={false}
                    onNavigate={(event) => {
                      if (window.location.hash) {
                        event.preventDefault();
                        window.location.assign(
                          languageHref + window.location.hash,
                        );
                      }
                    }}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {languageNames[alternate]}
                  </Link>
                </div>

                <div className={`border-t ${dividerBorder}`} />

                {/* 2. SECTION: PENGATURAN MODE TAMPILAN */}
                <div className="flex flex-col gap-1">
                  <span
                    className={`text-[10px] uppercase font-bold tracking-wider ${subTextColor} mb-0.5`}
                  >
                    {m.shell.theme}
                  </span>

                  {/* Light Option */}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeThemeMode("light");
                      setIsSettingsOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                      themeMode === "light" ? itemActive : itemHover
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Sun className="h-3.5 w-3.5 text-red-500" />
                      <span>{m.shell.light}</span>
                    </div>
                    {themeMode === "light" && (
                      <Check className="h-3.5 w-3.5 text-red-500" />
                    )}
                  </button>

                  {/* Dark Option */}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeThemeMode("dark");
                      setIsSettingsOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                      themeMode === "dark" ? itemActive : itemHover
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Moon className="h-3.5 w-3.5 text-red-500" />
                      <span>{m.shell.dark}</span>
                    </div>
                    {themeMode === "dark" && (
                      <Check className="h-3.5 w-3.5 text-red-500" />
                    )}
                  </button>

                  {/* System Option */}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeThemeMode("system");
                      setIsSettingsOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                      themeMode === "system" ? itemActive : itemHover
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Laptop className="h-3.5 w-3.5 text-red-500" />
                      <span>{m.shell.system}</span>
                    </div>
                    {themeMode === "system" && (
                      <Check className="h-3.5 w-3.5 text-red-500" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={`flex-1 bg-inherit ${
          activeTab === "network"
            ? "h-[calc(100dvh-3.25rem)] overflow-hidden"
            : "overflow-y-auto"
        }`}
      >
        {children}
      </main>
    </div>
  );
}
