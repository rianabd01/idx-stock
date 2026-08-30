"use client";

import { useCallback, useEffect, useState } from "react";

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

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/backend-api";

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordModalMode, setPasswordModalMode] =
    useState<PasswordModalMode>("set");
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // 1. Check active session on mount via HttpOnly Cookie (/auth/me)
  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/me`, {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "include",
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (isMounted && data?.user) {
            setUser({
              id: data.user.id,
              name: data.user.name,
              email: data.user.email,
              avatarUrl: data.user.avatar_url,
              authProvider: data.user.auth_provider,
              hasPassword: Boolean(data.user.has_password),
            });
          }
        } else if (isMounted) {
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

  // 2. Google OAuth Login (sets HttpOnly cookie on backend)
  const loginWithGoogle = useCallback(async (googleToken: string) => {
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
        const authedUser: AuthUser = {
          id: data.user?.id,
          name: data.user?.name || "Pengguna Google",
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
        errData?.detail || "Autentikasi Google gagal. Silakan coba lagi.",
      );
    } catch {
      setAuthError(
        "Gagal terhubung ke server autentikasi. Pastikan koneksi internet aktif.",
      );
    }
    setIsLoadingAuth(false);
  }, []);

  // 3. Email & Password Login (sets HttpOnly cookie on backend)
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
          const message =
            data?.detail || "Email atau kata sandi yang Anda masukkan salah.";
          setAuthError(message);
          setIsLoadingAuth(false);
          return false;
        }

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
        const networkError =
          "Tidak dapat terhubung ke server. Pastikan backend aktif.";
        setAuthError(networkError);
        setIsLoadingAuth(false);
        return false;
      }
    },
    [],
  );

  // 4. Logout (clears HttpOnly cookie on backend)
  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors during logout
    }
    setUser(null);
  }, []);

  // 5. Initial Password Setup for Google Users
  const setPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user?.email) {
        return {
          ok: false,
          error: "Anda harus login terlebih dahulu.",
        };
      }

      try {
        const res = await fetch(`${API_BASE_URL}/auth/set-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
            error: data?.detail || "Gagal mengatur kata sandi.",
          };
        }

        setUser((prev) => (prev ? { ...prev, hasPassword: true } : null));

        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Tidak dapat terhubung ke server backend.",
        };
      }
    },
    [user],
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
          error: "Anda harus login terlebih dahulu.",
        };
      }

      try {
        const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
            error: data?.detail || "Gagal memperbarui kata sandi.",
          };
        }

        return { ok: true };
      } catch {
        return {
          ok: false,
          error: "Tidak dapat terhubung ke server backend.",
        };
      }
    },
    [user],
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
