"use client";

import { RotateCcw, Search, X } from "lucide-react";
import type { NewsFilterState } from "../types";

interface NewsFilterBarProps {
  filter: NewsFilterState;
  onChangeFilter: (updater: (prev: NewsFilterState) => NewsFilterState) => void;
  onResetFilter: () => void;
  filteredCount: number;
  totalArticlesCount: number;
  availableSectors: string[];
  theme?: "dark" | "light";
}

export function NewsFilterBar({
  filter,
  onChangeFilter,
  onResetFilter,
  availableSectors,
  theme = "dark",
}: NewsFilterBarProps) {
  const isDark = theme === "dark";
  const isFiltered =
    filter.query !== "" ||
    filter.sector !== "all" ||
    filter.sentiment !== "all" ||
    filter.selectedTicker !== null;

  const searchInputStyle = isDark
    ? "border-stone-800 bg-stone-900/60 text-stone-100 placeholder-stone-500 focus:border-stone-600 focus:bg-stone-900"
    : "border-stone-300 bg-stone-100/80 text-stone-900 placeholder-stone-400 focus:border-stone-400 focus:bg-white";

  const dividerBorder = isDark ? "border-stone-800/60" : "border-stone-200";

  return (
    <div className={`flex flex-col gap-3 pb-3 border-b ${dividerBorder}`}>
      {/* Search Input */}
      <div className="relative w-full">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
        <input
          type="text"
          value={filter.query}
          onChange={(e) =>
            onChangeFilter((prev) => ({ ...prev, query: e.target.value }))
          }
          placeholder="Cari berita atau ticker saham (e.g. MEDC, kurs dolar)..."
          className={`w-full rounded-md border py-2 pl-9.5 pr-8 text-xs font-mono tracking-tight outline-none transition-all ${searchInputStyle}`}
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

      {/* Selected Ticker Chip (if active) */}
      {filter.selectedTicker && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-stone-400">Filter Ticker:</span>
          <span
            className={`flex items-center gap-1 px-2 py-0.5 font-mono text-xs font-bold rounded ${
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

      {/* Real Sector Tabs (from Database) & Reset - Horizontally Scrollable on Mobile */}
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
            Semua Sektor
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
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>
    </div>
  );
}
