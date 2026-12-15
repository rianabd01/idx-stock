"use client";

import {
  Building2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { formatMessage } from "@/i18n/messages";
import { formatLocales } from "@/lib/locales";
import type { GraphTheme } from "../helpers/graphStyles";
import type { NetworkNode, PublicationVersion } from "../types";

type GraphToolbarProps = {
  isSearching: boolean;
  query: string;
  relationshipDepth: number;
  results: NetworkNode[];
  theme: GraphTheme;
  versions: PublicationVersion[];
  onChangeQuery: (query: string) => void;
  onChangeRelationshipDepth: (depth: number) => void;
  onSelectNode: (node: NetworkNode) => void;
};

export function GraphToolbar({
  isSearching,
  onChangeQuery,
  onChangeRelationshipDepth,
  onSelectNode,
  query,
  relationshipDepth,
  results,
  theme,
  versions,
}: GraphToolbarProps) {
  const { locale, m } = useI18n();
  const isDark = theme === "dark";
  const [isMinimized, setIsMinimized] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        // user clicked outside
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const panelBg = isDark
    ? "border-stone-800 bg-stone-950/90 text-stone-100 shadow-xl backdrop-blur-md"
    : "border-stone-200 bg-white/95 text-stone-900 shadow-xl backdrop-blur-md";

  const searchInputStyle = isDark
    ? "border-stone-800 bg-stone-900/90 text-stone-100 placeholder-stone-500 focus:border-stone-600"
    : "border-stone-300 bg-stone-50 text-stone-900 placeholder-stone-400 focus:border-stone-400";

  const subTextColor = isDark ? "text-stone-400" : "text-stone-500";

  // 1. Minimized Compact Bar
  if (isMinimized) {
    return (
      <div
        className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 transition-all shadow-xl ${panelBg}`}
      >
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="flex items-center gap-2 truncate text-left cursor-pointer hover:opacity-90 flex-1 min-w-0"
          title={m.graph.openSearch}
        >
          <Search className="h-3.5 w-3.5 text-red-500 shrink-0" />
          <span className="text-xs font-semibold truncate">
            {query.trim()
              ? formatMessage(m.graph.searchQuery, { query })
              : m.graph.search}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            title={m.graph.openToolbar}
            className={`p-1 rounded transition-colors cursor-pointer ${
              isDark
                ? "hover:bg-stone-900 text-stone-300"
                : "hover:bg-stone-100 text-stone-700"
            }`}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 2. Full Expanded Toolbar
  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-2.5 rounded-lg border p-3 transition-all ${panelBg}`}
    >
      {/* Top Row: Search Input + Minimize Toggle */}
      <div className="flex items-center gap-2">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder={m.graph.searchPlaceholder}
            className={`w-full rounded-md border py-1.5 pl-8.5 pr-7 text-xs tracking-tight outline-none transition-all ${searchInputStyle}`}
          />
          {isSearching ? (
            <output className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-stone-400">
              <Loader2
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
              />
              <span className="sr-only">{m.graph.searching}</span>
            </output>
          ) : (
            query && (
              <button
                type="button"
                aria-label={m.common.clearSearch}
                onClick={() => onChangeQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200 cursor-pointer p-0.5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )
          )}
        </div>

        {/* Minimize Button */}
        <button
          type="button"
          onClick={() => setIsMinimized(true)}
          title={m.graph.minimizeToolbar}
          aria-label={m.graph.minimizeToolbar}
          className={`flex h-7 w-7 items-center justify-center rounded border transition-colors cursor-pointer shrink-0 ${
            isDark
              ? "border-stone-800 bg-stone-900/60 text-stone-400 hover:text-stone-100 hover:bg-stone-900"
              : "border-stone-200 bg-stone-50 text-stone-600 hover:text-stone-950 hover:bg-stone-100"
          }`}
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Secondary Controls Bar: Relationship Depth & Version */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-inherit text-xs">
        {/* Depth Selector */}
        <div className="flex items-center gap-1.5">
          <span className={`text-[11px] font-medium ${subTextColor}`}>
            {m.graph.depth}
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((depth) => {
              const isActive = relationshipDepth === depth;
              return (
                <button
                  key={depth}
                  type="button"
                  onClick={() => onChangeRelationshipDepth(depth)}
                  className={`flex h-6 w-6 items-center justify-center rounded border text-[11px] font-bold transition-colors cursor-pointer ${
                    isActive
                      ? isDark
                        ? "border-red-500/60 bg-red-950/80 text-red-300"
                        : "border-red-400 bg-red-100 text-red-950"
                      : isDark
                        ? "border-stone-800 bg-stone-900/60 text-stone-400 hover:text-stone-200"
                        : "border-stone-200 bg-stone-100 text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {depth}
                </button>
              );
            })}
          </div>
        </div>

        {/* Period / Version Label */}
        {versions && versions.length > 0 && (
          <div className="flex items-center gap-1">
            <span
              className={`text-[10px] font-bold tracking-wider ${subTextColor}`}
            >
              {m.graph.publication}{" "}
              {new Intl.DateTimeFormat(formatLocales[locale], {
                dateStyle: "medium",
                timeZone: "UTC",
              }).format(new Date(versions[0].period_date))}
            </span>
          </div>
        )}
      </div>

      {/* Autocomplete Search Results Dropdown */}
      {results.length > 0 && query.trim() && (
        <div
          className={`absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-lg border shadow-2xl ${panelBg}`}
        >
          <div className="flex flex-col divide-y divide-inherit">
            {results.map((node) => {
              const isCompany = node.type === "company";
              const companyFullName =
                isCompany && node.data?.company_name
                  ? String(node.data.company_name)
                  : null;
              const fullTitle =
                isCompany && companyFullName
                  ? `${node.label} • ${companyFullName}`
                  : node.label;

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(node);
                  }}
                  title={fullTitle}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                    isDark
                      ? "hover:bg-stone-900 text-stone-200 hover:text-stone-100"
                      : "hover:bg-stone-50 text-stone-800 hover:text-stone-950"
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate min-w-0 flex-1">
                    <div
                      className={`flex h-6 w-6 items-center justify-center rounded shrink-0 ${
                        isCompany
                          ? isDark
                            ? "bg-red-950/80 text-red-400 border border-red-500/30"
                            : "bg-red-100 text-red-900 border border-red-300"
                          : isDark
                            ? "bg-stone-800 text-stone-300 border border-stone-700"
                            : "bg-stone-100 text-stone-700 border border-stone-300"
                      }`}
                    >
                      {isCompany ? (
                        <Building2 className="h-3.5 w-3.5" />
                      ) : (
                        <Users className="h-3.5 w-3.5" />
                      )}
                    </div>

                    <div className="flex flex-col truncate min-w-0 flex-1">
                      <span className="font-bold text-xs leading-tight truncate">
                        {isCompany ? `$${node.label}` : node.label}
                      </span>
                      {companyFullName && (
                        <span
                          className={`text-[11px] leading-tight truncate ${subTextColor}`}
                        >
                          {companyFullName}
                        </span>
                      )}
                    </div>
                  </div>

                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] uppercase font-semibold shrink-0 ${
                      isCompany
                        ? isDark
                          ? "bg-red-950/40 text-red-300"
                          : "bg-red-50 text-red-900"
                        : isDark
                          ? "bg-stone-800 text-stone-400"
                          : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {isCompany ? m.common.issuer : m.common.investor}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
