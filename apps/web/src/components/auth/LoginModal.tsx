"use client";

import { AlertCircle, ChevronDown, Eye, EyeOff, LogIn, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginWithEmailPassword: (
    email: string,
    password: string,
  ) => Promise<boolean>;
  onLoginWithGoogle: (token: string) => Promise<void>;
  isLoadingAuth?: boolean;
  authError?: string | null;
  theme?: "dark" | "light";
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          prompt: () => void;
        };
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (tokenResponse: { access_token: string }) => void;
          }) => {
            requestAccessToken: () => void;
          };
        };
      };
    };
  }
}

export function LoginModal({
  isOpen,
  onClose,
  onLoginWithEmailPassword,
  onLoginWithGoogle,
  isLoadingAuth = false,
  authError = null,
  theme = "dark",
}: LoginModalProps) {
  const { m } = useI18n();
  const isDark = theme === "dark";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [missingClientIdNotice, setMissingClientIdNotice] = useState(false);
  const [isDemoAccordionOpen, setIsDemoAccordionOpen] = useState(false);

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Load Google Identity Services script
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (!document.getElementById("google-gis-script")) {
      const script = document.createElement("script");
      script.id = "google-gis-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleGoogleSignInClick = () => {
    if (googleClientId && window.google?.accounts?.oauth2) {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: "openid email profile",
        callback: (tokenResponse) => {
          if (tokenResponse?.access_token) {
            onLoginWithGoogle(tokenResponse.access_token);
          }
        },
      });
      tokenClient.requestAccessToken();
      return;
    }

    if (!googleClientId) {
      setMissingClientIdNotice(true);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      return;
    }
    await onLoginWithEmailPassword(email, password);
  };

  const handleAutofillDemo = () => {
    setEmail("demo@email.com");
    setPassword("Demo123#");
  };

  const modalBg = isDark
    ? "border-stone-800 bg-stone-950 text-stone-100 shadow-2xl"
    : "border-stone-200 bg-white text-stone-900 shadow-2xl";

  const inputBg = isDark
    ? "border-stone-800 bg-stone-900 text-stone-100 placeholder-stone-500 focus:border-stone-600"
    : "border-stone-300 bg-stone-50 text-stone-900 placeholder-stone-400 focus:border-stone-400";

  const dividerBorder = isDark ? "border-stone-800/80" : "border-stone-200";

  const errorBannerStyle = isDark
    ? "border-red-500/40 bg-red-950/40 text-red-300"
    : "border-red-200 bg-red-50 text-red-700";

  const errorIconStyle = isDark ? "text-red-400" : "text-red-600";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] sm:pt-[16vh] bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      <button
        type="button"
        aria-label={m.auth.closeLogin}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div
        className={`relative z-10 w-full max-w-sm border p-6 transition-all duration-200 ${modalBg}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-inherit pb-3">
          <div>
            <h3 className="font-bold text-sm tracking-tight">
              {m.common.signIn}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            title={m.common.closeEscape}
            className={`p-1 transition-colors cursor-pointer ${
              isDark
                ? "text-stone-400 hover:text-stone-200"
                : "text-stone-500 hover:text-stone-900"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3">
          {/* Error Notice */}
          {authError && (
            <div
              className={`flex items-center gap-2 border px-3 py-2 text-xs rounded-sm ${errorBannerStyle}`}
            >
              <AlertCircle className={`h-4 w-4 shrink-0 ${errorIconStyle}`} />
              <span>{authError}</span>
            </div>
          )}

          {/* 1. Google Sign In Button */}
          <button
            type="button"
            onClick={handleGoogleSignInClick}
            disabled={isLoadingAuth}
            className={`flex items-center justify-center gap-2.5 border py-2.5 px-4 text-xs font-bold transition-all cursor-pointer ${
              isDark
                ? "border-stone-700 bg-stone-900 text-stone-100 hover:border-stone-500 hover:bg-stone-850 shadow-xs"
                : "border-stone-300 bg-white text-stone-900 hover:border-stone-400 hover:bg-stone-50 shadow-xs"
            }`}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
            <span>
              {isLoadingAuth ? m.auth.connecting : m.auth.continueGoogle}
            </span>
          </button>

          {/* Notice if NEXT_PUBLIC_GOOGLE_CLIENT_ID is missing */}
          {missingClientIdNotice && !googleClientId && (
            <div
              className={`flex flex-col gap-1 border p-2.5 text-[11px] leading-snug rounded-sm ${
                isDark
                  ? "border-red-500/40 bg-red-950/40 text-red-200"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isDark ? "text-red-400" : "text-red-600"
                  }`}
                />
                <span>{m.auth.googleUnavailable}</span>
              </div>
            </div>
          )}

          {/* Divider */}
          <div className="relative my-0.5 flex items-center justify-center">
            <div className={`w-full border-t ${dividerBorder}`} />
            <span
              className={`absolute px-2 text-[10px] uppercase font-bold tracking-wider ${
                isDark
                  ? "bg-stone-950 text-stone-500"
                  : "bg-white text-stone-400"
              }`}
            >
              {m.auth.orEmail}
            </span>
          </div>

          {/* 2. Email & Password Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
            <div className="flex flex-col gap-1">
              <label htmlFor="email-input" className="text-xs font-semibold">
                {m.common.email}
              </label>
              <input
                id="email-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={m.auth.emailPlaceholder}
                className={`rounded-sm border px-3 py-1.5 text-xs tracking-tight outline-none transition-colors ${inputBg}`}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="password-input" className="text-xs font-semibold">
                {m.common.password}
              </label>
              <div className="relative">
                <input
                  id="password-input"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full rounded-sm border py-1.5 pl-3 pr-8 text-xs tracking-tight outline-none transition-colors ${inputBg}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoadingAuth}
              className={`mt-1 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                isDark
                  ? "bg-red-600 text-white hover:bg-red-500"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{isLoadingAuth ? m.auth.processing : m.common.signIn}</span>
            </button>

            {/* Demo Account Accordion */}
            <div
              className={`mt-2 flex flex-col rounded-md border transition-all duration-200 text-xs overflow-hidden ${
                isDark
                  ? "border-stone-800 bg-stone-900/60 text-stone-300"
                  : "border-stone-200 bg-stone-50/80 text-stone-700 shadow-2xs"
              }`}
            >
              <button
                type="button"
                onClick={() => setIsDemoAccordionOpen((prev) => !prev)}
                className={`flex w-full items-center justify-between p-2.5 text-left transition-colors cursor-pointer ${
                  isDark
                    ? "hover:bg-stone-850 text-stone-300"
                    : "hover:bg-stone-100 text-stone-800"
                }`}
              >
                <span className="font-semibold text-xs tracking-tight">
                  {m.auth.demo}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-stone-400 transition-transform duration-200 ${
                    isDemoAccordionOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <div
                className={`grid transition-all duration-200 ease-out ${
                  isDemoAccordionOpen
                    ? "grid-rows-[1fr] opacity-100 border-t border-inherit/60"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <button
                    type="button"
                    onClick={handleAutofillDemo}
                    title={m.auth.autofill}
                    className="flex flex-col gap-2 p-2.5 text-left w-full cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    <div className="grid grid-cols-1 gap-1.5 text-[11px] w-full">
                      <div className="flex items-center justify-between gap-2 border-b border-inherit/40 pb-1">
                        <span className="text-stone-400 font-sans text-[10px] uppercase">
                          {m.common.email}
                        </span>
                        <span className="font-semibold text-stone-100 dark:text-stone-100 text-stone-900 select-all">
                          demo@email.com
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-stone-400 font-sans text-[10px] uppercase">
                          {m.common.password}
                        </span>
                        <span className="font-semibold text-stone-100 dark:text-stone-100 text-stone-900 select-all">
                          Demo123#
                        </span>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
