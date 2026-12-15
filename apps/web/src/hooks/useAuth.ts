"use client";

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { messages } from "@/i18n/messages";
import type { Locale } from "@/lib/locales";

export type AuthUser = {
  id?: string;
  name: string;
  email: string;
  avatarUrl?: string;
  token?: string;
  authProvider?: "google" | "email";
  hasPassword?: boolean;
};

export type PasswordModalMode = "set" | "change";

const authErrorKeys = new Map<string, keyof typeof messages.en.auth>([
  ["Email dan password wajib diisi.", "missingCredentials"],
  ["Email atau password salah.", "invalidCredentials"],
  ["Google authentication failed", "googleFailed"],
  ["Anda tidak dapat mengubah kata sandi akun ini.", "passwordForbidden"],
  ["Password minimal harus 6 karakter.", "passwordTooShort"],
  ["Password baru minimal 6 karakter.", "passwordTooShort"],
  [
    "Akun ini sudah memiliki kata sandi. Gunakan fitur Ganti Kata Sandi.",
    "passwordAlreadySet",
  ],
  ["Password saat ini wajib diisi.", "currentRequired"],
  ["Password saat ini salah.", "currentIncorrect"],
  ["Pengguna tidak ditemukan.", "userMissing"],
]);

function localizeAuthError(detail: unknown, fallback: string, locale: Locale) {
  if (typeof detail !== "string" || !detail) return fallback;
  if (locale === "id") return detail;
  const key = authErrorKeys.get(detail);
  return key ? messages.en.auth[key] : fallback;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";
const AUTH_TOKEN_STORAGE_KEY = "idx-stock:auth-token";

function getStoredAuthToken(): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || undefined;
  } catch {
    return undefined;
  }
}

function setStoredAuthToken(token?: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function useAuth() {
  const { locale, m } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordModalMode, setPasswordModalMode] =
    useState<PasswordModalMode>("set");
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // 1. Check active session on mount via HttpOnly Cookie or persisted Bearer token (/auth/me)
  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      const storedToken = getStoredAuthToken();

      try {
        const res = await fetch(`${API_BASE_URL}/auth/me`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(storedToken ? { Authorization: `Bearer ${storedToken}` } : {}),
          },
          credentials: "include",
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (isMounted && data?.user) {
            const resolvedToken = data.token || storedToken;
            if (resolvedToken) {
              setStoredAuthToken(resolvedToken);
            }
            setUser({
              id: data.user.id,
              name: data.user.name,
              email: data.user.email,
              avatarUrl: data.user.avatar_url,
              token: resolvedToken,
              authProvider: data.user.auth_provider,
              hasPassword: Boolean(data.user.has_password),
            });
          }
        } else if (isMounted) {
          if (res.status === 401) {
            setStoredAuthToken(undefined);
          }
          setUser(null);
        }
      } catch {
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsCheckingSession(false);
        }
      }
    }

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Google OAuth Login (sets HttpOnly cookie on backend & persists session token)
  const loginWithGoogle = useCallback(
    async (googleToken: string) => {
      setIsLoadingAuth(true);
      setAuthError(null);
      try {
        const res = await fetch(`${API_BASE_URL}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token: googleToken }),
        });

        if (res.ok) {
          const data = await res.json();
          setStoredAuthToken(data.token);
          const authedUser: AuthUser = {
            id: data.user?.id,
            name: data.user?.name || m.auth.googleUser,
            email: data.user?.email || "",
            avatarUrl: data.user?.avatar_url,
            token: data.token,
            authProvider: "google",
            hasPassword: Boolean(data.user?.has_password),
          };
          setUser(authedUser);
          setIsLoginModalOpen(false);
          setIsLoadingAuth(false);
          return;
        }

        const errData = await res.json().catch(() => ({}));
        setAuthError(
          localizeAuthError(errData?.detail, m.auth.googleFailed, locale),
        );
      } catch {
        setAuthError(m.auth.authUnreachable);
      }
      setIsLoadingAuth(false);
    },
    [locale, m.auth],
  );

  // 3. Email & Password Login (sets HttpOnly cookie on backend & persists session token)
  const loginWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setIsLoadingAuth(true);
      setAuthError(null);

      try {
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email, password }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          const fallback =
            res.status === 401
              ? m.auth.invalidCredentials
              : m.auth.signInFailed;
          const message = localizeAuthError(data?.detail, fallback, locale);
          setAuthError(message);
          setIsLoadingAuth(false);
          return false;
        }

        setStoredAuthToken(data.token);
        const authedUser: AuthUser = {
          id: data.user?.id,
          name: data.user?.name || email.split("@")[0],
          email: data.user?.email || email,
          avatarUrl: data.user?.avatar_url,
          token: data.token,
          authProvider: data.user?.auth_provider || "email",
          hasPassword: true,
        };

        setUser(authedUser);
        setIsLoginModalOpen(false);
        setIsLoadingAuth(false);
        return true;
      } catch {
        setAuthError(m.auth.serverUnreachable);
        setIsLoadingAuth(false);
        return false;
      }
    },
    [locale, m.auth],
  );

  // 4. Logout (clears HttpOnly cookie on backend and persisted token)
  const logout = useCallback(async () => {
    const token = user?.token || getStoredAuthToken();
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: "include",
      });
    } catch {
      // Ignore network errors during logout
    }
    setStoredAuthToken(undefined);
    setUser(null);
  }, [user?.token]);

  // 5. Initial Password Setup for Google Users
  const setPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user?.email) {
        return {
          ok: false,
          error: m.auth.signInRequired,
        };
      }

      const token = user.token || getStoredAuthToken();

      try {
        const res = await fetch(`${API_BASE_URL}/auth/set-password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          body: JSON.stringify({
            email: user.email,
            password,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          return {
            ok: false,
            error: localizeAuthError(data?.detail, m.auth.setFailed, locale),
          };
        }

        setUser((prev) => (prev ? { ...prev, hasPassword: true } : null));

        return { ok: true };
      } catch {
        return {
          ok: false,
          error: m.auth.serverUnreachable,
        };
      }
    },
    [locale, m.auth, user],
  );

  // 6. Change Existing Password
  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!user?.email) {
        return {
          ok: false,
          error: m.auth.signInRequired,
        };
      }

      const token = user.token || getStoredAuthToken();

      try {
        const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          body: JSON.stringify({
            email: user.email,
            current_password: currentPassword,
            new_password: newPassword,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          return {
            ok: false,
            error: localizeAuthError(data?.detail, m.auth.changeFailed, locale),
          };
        }

        return { ok: true };
      } catch {
        return {
          ok: false,
          error: m.auth.serverUnreachable,
        };
      }
    },
    [locale, m.auth, user],
  );

  const openLoginModal = useCallback(() => {
    setAuthError(null);
    setIsLoginModalOpen(true);
  }, []);

  const closeLoginModal = useCallback(() => {
    setIsLoginModalOpen(false);
    setAuthError(null);
  }, []);

  const openSetPasswordModal = useCallback(() => {
    setPasswordModalMode("set");
    setIsPasswordModalOpen(true);
  }, []);

  const openChangePasswordModal = useCallback(() => {
    setPasswordModalMode("change");
    setIsPasswordModalOpen(true);
  }, []);

  const closePasswordModal = useCallback(() => {
    setIsPasswordModalOpen(false);
  }, []);

  return {
    user,
    isLoggedIn: Boolean(user),
    isCheckingSession,
    isLoadingAuth,
    authError,
    isLoginModalOpen,
    isPasswordModalOpen,
    passwordModalMode,
    openLoginModal,
    closeLoginModal,
    openSetPasswordModal,
    openChangePasswordModal,
    closePasswordModal,
    loginWithGoogle,
    loginWithEmailPassword,
    logout,
    setPassword,
    setInitialPassword: setPassword,
    changePassword,
  };
}
