"use client";

import { Calendar, Filter, RotateCcw, Search, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import type { DatePresetType, NewsFilterState } from "../types";

interface NewsFilterBarProps {
  filter: NewsFilterState;
  onChangeFilter: (updater: (prev: NewsFilterState) => NewsFilterState) => void;
  onResetFilter: () => void;
  filteredCount: number;
  totalArticlesCount: number;
  availableSectors: string[];
  theme?: "dark" | "light";
}

function getISODateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function NewsFilterBar({
  filter,
  onChangeFilter,
  onResetFilter,
  availableSectors,
  theme = "dark",
}: NewsFilterBarProps) {
  const { m } = useI18n();
  const isDark = theme === "dark";
  const isFiltered =
    filter.query !== "" ||
    filter.sector !== "all" ||
    filter.sentiment !== "all" ||
    filter.relevance !== "relevant" ||
    filter.selectedTicker !== null ||
    filter.datePreset !== "all" ||
    filter.dateFrom !== null ||
    filter.dateTo !== null;

  const searchInputStyle = isDark
    ? "border-stone-800 bg-stone-900/60 text-stone-100 placeholder-stone-500 focus:border-stone-600 focus:bg-stone-900"
    : "border-stone-300 bg-stone-100/80 text-stone-900 placeholder-stone-400 focus:border-stone-400 focus:bg-white";

  const dateInputStyle = isDark
    ? "border-stone-800 bg-stone-900 text-stone-200 focus:border-stone-600"
    : "border-stone-300 bg-white text-stone-900 focus:border-stone-400";

  const dividerBorder = isDark ? "border-stone-800/60" : "border-stone-200";

  const handleSelectDatePreset = (preset: DatePresetType) => {
    if (preset === "all") {
      onChangeFilter((prev) => ({
        ...prev,
        datePreset: "all",
        dateFrom: null,
        dateTo: null,
      }));
      return;
    }

    const now = new Date();
    const todayStr = getISODateString(now);

    if (preset === "today") {
      onChangeFilter((prev) => ({
        ...prev,
        datePreset: "today",
        dateFrom: todayStr,
        dateTo: todayStr,
      }));
    } else if (preset === "7d") {
      const past = new Date();
      past.setDate(now.getDate() - 7);
      onChangeFilter((prev) => ({
        ...prev,
        datePreset: "7d",
        dateFrom: getISODateString(past),
        dateTo: todayStr,
      }));
    } else if (preset === "30d") {
      const past = new Date();
      past.setDate(now.getDate() - 30);
      onChangeFilter((prev) => ({
        ...prev,
        datePreset: "30d",
        dateFrom: getISODateString(past),
        dateTo: todayStr,
      }));
    } else if (preset === "custom") {
      onChangeFilter((prev) => ({
        ...prev,
        datePreset: "custom",
      }));
    }
  };

  return (
    <div className={`flex flex-col gap-3 pb-3 border-b ${dividerBorder}`}>
      {/* 1. Search Input */}
      <div className="relative w-full">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
        <input
          type="text"
          value={filter.query}
          onChange={(e) =>
            onChangeFilter((prev) => ({ ...prev, query: e.target.value }))
          }
          placeholder={m.news.searchPlaceholder}
          className={`w-full rounded-md border py-2 pl-9.5 pr-8 text-xs tracking-tight outline-none transition-all ${searchInputStyle}`}
        />
        {filter.query && (
          <button
            type="button"
            onClick={() => onChangeFilter((prev) => ({ ...prev, query: "" }))}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer p-1"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* 2. Active Ticker Chip (if filtered by specific ticker) */}
      {filter.selectedTicker && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-stone-400">{m.news.tickerFilter}</span>
          <span
            className={`flex items-center gap-1 px-2 py-0.5 text-xs font-bold rounded ${
              isDark
                ? "bg-red-950/80 text-red-300 border border-red-500/40"
                : "bg-red-100 text-red-900 border border-red-300"
            }`}
          >
            ${filter.selectedTicker}
            <button
              type="button"
              onClick={() =>
                onChangeFilter((prev) => ({ ...prev, selectedTicker: null }))
              }
              className="hover:opacity-70 cursor-pointer ml-1"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        </div>
      )}

      {/* 3. Date Filters & Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 max-w-full">
          <div className="flex items-center gap-1 mr-1 text-stone-400 text-xs shrink-0">
            <Calendar className="h-3.5 w-3.5" />
            <span className="hidden sm:inline text-[11px] font-medium">
              {m.news.publishDate}
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleSelectDatePreset("all")}
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.datePreset === "all"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.common.all}
          </button>

          <button
            type="button"
            onClick={() => handleSelectDatePreset("today")}
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.datePreset === "today"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.news.today}
          </button>

          <button
            type="button"
            onClick={() => handleSelectDatePreset("7d")}
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.datePreset === "7d"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.news.last7Days}
          </button>

          <button
            type="button"
            onClick={() => handleSelectDatePreset("30d")}
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.datePreset === "30d"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.news.last30Days}
          </button>

          <button
            type="button"
            onClick={() => handleSelectDatePreset("custom")}
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.datePreset === "custom"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.news.customRange}
          </button>
        </div>

        {/* Relevance Filter & Custom Date Range Pickers */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 py-0.5">
            <div className="flex items-center gap-1 mr-1 text-stone-400 text-xs shrink-0">
              <Filter className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-[11px] font-medium">
                {m.news.relevance}
              </span>
            </div>
            {(
              [
                { value: "relevant", label: m.news.relevant },
                { value: "all", label: m.common.all },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChangeFilter((prev) => ({
                    ...prev,
                    relevance: opt.value,
                  }))
                }
                className={`cursor-pointer px-2 py-1 text-xs transition-colors shrink-0 ${
                  filter.relevance === opt.value
                    ? isDark
                      ? "font-bold text-stone-100"
                      : "font-bold text-stone-950"
                    : isDark
                      ? "text-stone-400 hover:text-stone-200"
                      : "text-stone-500 hover:text-stone-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filter.datePreset === "custom" && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={filter.dateFrom || ""}
                onChange={(e) =>
                  onChangeFilter((prev) => ({
                    ...prev,
                    dateFrom: e.target.value || null,
                  }))
                }
                title={m.news.startDate}
                className={`rounded border px-2 py-1 text-xs outline-none transition-colors cursor-pointer ${dateInputStyle}`}
              />
              <span className="text-stone-400 text-xs">-</span>
              <input
                type="date"
                value={filter.dateTo || ""}
                onChange={(e) =>
                  onChangeFilter((prev) => ({
                    ...prev,
                    dateTo: e.target.value || null,
                  }))
                }
                title={m.news.endDate}
                className={`rounded border px-2 py-1 text-xs outline-none transition-colors cursor-pointer ${dateInputStyle}`}
              />
            </div>
          )}
        </div>
      </div>

      {/* 4. Real Sector Tabs (from Database) & Reset Button */}
      <div className="flex items-center justify-between gap-2 max-w-full">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 max-w-full">
          <button
            type="button"
            onClick={() =>
              onChangeFilter((prev) => ({ ...prev, sector: "all" }))
            }
            className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
              filter.sector === "all"
                ? isDark
                  ? "font-bold text-stone-100"
                  : "font-bold text-stone-950"
                : isDark
                  ? "text-stone-400 hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-900"
            }`}
          >
            {m.news.allSectors}
          </button>

          {availableSectors.map((sectorName) => {
            const isActive = filter.sector === sectorName;
            return (
              <button
                key={sectorName}
                type="button"
                onClick={() =>
                  onChangeFilter((prev) => ({ ...prev, sector: sectorName }))
                }
                className={`cursor-pointer px-2.5 py-1 text-xs transition-colors shrink-0 ${
                  isActive
                    ? isDark
                      ? "font-bold text-stone-100"
                      : "font-bold text-stone-950"
                    : isDark
                      ? "text-stone-400 hover:text-stone-200"
                      : "text-stone-500 hover:text-stone-900"
                }`}
              >
                {sectorName}
              </button>
            );
          })}
        </div>

        {isFiltered && (
          <button
            type="button"
            onClick={onResetFilter}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
              isDark
                ? "text-red-400 hover:text-red-300"
                : "text-red-700 hover:text-red-900"
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">{m.news.reset}</span>
          </button>
        )}
      </div>
    </div>
  );
}
