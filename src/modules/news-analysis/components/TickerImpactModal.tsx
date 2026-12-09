"use client";

import { ArrowUpRight, GitFork, X } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import type { ImpactedTicker, NewsArticle } from "../types";

interface TickerImpactModalProps {
  ticker: ImpactedTicker | null;
  article: NewsArticle | null;
  isOpen: boolean;
  onClose: () => void;
  onInspectNetworkTicker?: (ticker: string) => void;
  theme?: "dark" | "light";
}

export function TickerImpactModal({
  ticker,
  isOpen,
  onClose,
  onInspectNetworkTicker,
  theme = "dark",
}: TickerImpactModalProps) {
  const { m } = useI18n();
  const isDark = theme === "dark";

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !ticker) {
    return null;
  }

  const modalBg = isDark
    ? "border-stone-800 bg-stone-950 text-stone-100 shadow-2xl"
    : "border-stone-200 bg-white text-stone-900 shadow-2xl";

  const titleColor = isDark ? "text-stone-100" : "text-stone-950";
  const metricLabelColor = isDark ? "text-stone-400" : "text-stone-600";

  const closeBtnStyle = isDark
    ? "bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-stone-100"
    : "bg-stone-100 text-stone-700 hover:bg-stone-200 hover:text-stone-950";

  const actionBtnStyle = isDark
    ? "border border-red-500/60 bg-red-500/10 text-red-300 hover:bg-red-500/20"
    : "border border-red-400 bg-red-50 text-red-950 hover:bg-red-100 font-bold";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] sm:pt-[16vh] bg-black/60 p-4 backdrop-blur-xs overflow-y-auto"
    >
      {/* Backdrop click to close */}
      <button
        type="button"
        aria-label={m.common.closeDialog}
        onClick={onClose}
        className="fixed inset-0 cursor-default"
      />

      <div
        className={`relative z-10 w-full max-w-lg border p-6 transition-all duration-200 ${modalBg}`}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-inherit pb-3">
          <div className="flex flex-col gap-1">
            <h3 className={`text-base font-bold tracking-tight ${titleColor}`}>
              {ticker.name}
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

        {/* Modal Body */}
        <div className="flex flex-col gap-4 py-4">
          {/* Impact Rationale */}
          <div className="flex flex-col gap-1.5 pt-1">
            <span
              className={`text-xs font-bold uppercase tracking-wider ${metricLabelColor}`}
            >
              {m.news.rationale}
            </span>
            <p className="text-xs md:text-sm leading-relaxed">
              {ticker.impactReason}
            </p>
          </div>

          {/* Sentiment Status */}
          <div className="flex items-center border-inherit pt-3 text-xs">
            <span className={metricLabelColor}>
              {m.news.impact}{" "}
              <span className="font-bold capitalize">
                {ticker.sentiment === "bullish"
                  ? m.news.positive
                  : ticker.sentiment === "bearish"
                    ? m.news.negative
                    : m.news.neutral}
              </span>
            </span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-inherit pt-3">
          <button
            type="button"
            onClick={onClose}
            className={`px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${closeBtnStyle}`}
          >
            {m.common.close}
          </button>

          {ticker.hasNetworkNode && onInspectNetworkTicker && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onInspectNetworkTicker(ticker.ticker);
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${actionBtnStyle}`}
            >
              <GitFork className="h-3.5 w-3.5" />
              <span>{m.news.openGraph}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
