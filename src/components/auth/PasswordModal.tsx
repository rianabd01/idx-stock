"use client";

import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  X,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { PasswordModalMode } from "@/hooks/useAuth";

interface PasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: PasswordModalMode;
  onSetPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  userEmail?: string;
  theme?: "dark" | "light";
}

export function PasswordModal({
  isOpen,
  onClose,
  mode,
  onSetPassword,
  onChangePassword,
  userEmail,
  theme = "dark",
}: PasswordModalProps) {
  const isDark = theme === "dark";
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError(null);
      setIsSuccess(false);
      setIsSubmitting(false);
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "change" && !currentPassword) {
      setError("Password saat ini wajib diisi.");
      return;
    }

    if (newPassword.length < 6) {
      setError("Password baru minimal harus 6 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password baru tidak cocok.");
      return;
    }

    setIsSubmitting(true);

    if (mode === "set") {
      const res = await onSetPassword(newPassword);
      setIsSubmitting(false);
      if (res.ok) {
        setIsSuccess(true);
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setError(res.error || "Gagal mengatur kata sandi.");
      }
    } else {
      const res = await onChangePassword(currentPassword, newPassword);
      setIsSubmitting(false);
      if (res.ok) {
        setIsSuccess(true);
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setError(res.error || "Gagal memperbarui kata sandi.");
      }
    }
  };

  const modalBg = isDark
    ? "border-stone-800 bg-stone-950 text-stone-100 shadow-2xl"
    : "border-stone-200 bg-white text-stone-900 shadow-2xl";

  const inputBg = isDark
    ? "border-stone-800 bg-stone-900 text-stone-100 placeholder-stone-500 focus:border-stone-600"
    : "border-stone-300 bg-stone-50 text-stone-900 placeholder-stone-400 focus:border-stone-400";

  const subTextColor = isDark ? "text-stone-400" : "text-stone-500";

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
        aria-label="Tutup dialog"
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div
        className={`relative z-10 w-full max-w-sm border p-6 transition-all duration-200 ${modalBg}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-inherit pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-red-500 shrink-0" />
            <div>
              <h3 className="font-bold text-sm tracking-tight">
                {mode === "set" ? "Atur Kata Sandi" : "Ganti Kata Sandi"}
              </h3>
              <p className={`text-[11px] ${subTextColor}`}>
                {mode === "set"
                  ? "Buat kata sandi untuk login via email."
                  : userEmail || "Perbarui kata sandi akun Anda."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Tutup (ESC)"
            className={`p-1 transition-colors cursor-pointer ${
              isDark
                ? "text-stone-400 hover:text-stone-200"
                : "text-stone-500 hover:text-stone-900"
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isSuccess ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <Check
              className={`h-8 w-8 ${
                isDark ? "text-emerald-400" : "text-emerald-600"
              }`}
            />
            <p
              className={`text-xs font-bold ${
                isDark ? "text-emerald-400" : "text-emerald-600"
              }`}
            >
              {mode === "set"
                ? "Kata sandi berhasil disimpan!"
                : "Kata sandi berhasil diperbarui!"}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
            {error && (
              <div
                className={`flex items-center gap-2 border px-3 py-2 text-xs rounded-sm ${errorBannerStyle}`}
              >
                <AlertCircle className={`h-4 w-4 shrink-0 ${errorIconStyle}`} />
                <span>{error}</span>
              </div>
            )}

            {/* Current Password Field (Only for change mode) */}
            {mode === "change" && (
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="current-password"
                  className="text-xs font-semibold"
                >
                  Password Saat Ini
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    type={showCurrentPassword ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password lama"
                    className={`w-full rounded-sm border py-1.5 pl-3 pr-8 text-xs font-mono tracking-tight outline-none transition-colors ${inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* New Password */}
            <div className="flex flex-col gap-1">
              <label htmlFor="new-password" className="text-xs font-semibold">
                {mode === "change" ? "Password Baru" : "Kata Sandi Baru"}
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className={`w-full rounded-sm border py-1.5 pl-3 pr-8 text-xs font-mono tracking-tight outline-none transition-colors ${inputBg}`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="confirm-password"
                className="text-xs font-semibold"
              >
                Konfirmasi Password Baru
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className={`rounded-sm border px-3 py-1.5 text-xs font-mono tracking-tight outline-none transition-colors ${inputBg}`}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`mt-2 flex items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                isDark
                  ? "bg-red-600 text-white hover:bg-red-500"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>
                {isSubmitting
                  ? "Menyimpan..."
                  : mode === "set"
                    ? "Simpan Kata Sandi"
                    : "Perbarui Kata Sandi"}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
