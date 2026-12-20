"use client";

import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import type { FinancialStatementItem, StatementType } from "../types";
import {
  buildStatementTree,
  type StatementTreeNode,
} from "./buildStatementTree";
import {
  formatMoneyCompact,
  formatMoneyExact,
  normalizeDisplaySign,
} from "./formatters";

export interface StatementSectionInput {
  statementType: StatementType;
  title: string;
  items: FinancialStatementItem[];
}

export interface StatementPeriodColumn {
  id?: string;
  periodLabel: string;
  currency: string;
  isPending?: boolean;
  isLoading?: boolean;
  isEmpty?: boolean;
  removable?: boolean;
  itemsByStatement: Partial<Record<StatementType, FinancialStatementItem[]>>;
}

interface FinancialStatementTableProps {
  sections: StatementSectionInput[];
  currency: string;
  displayMode?: "native" | "idr";
  periodLabel?: string;
  columns?: StatementPeriodColumn[];
  availablePeriods?: string[];
  onAddColumn?: () => void;
  onSelectPeriod?: (colId: string, period: string) => void;
  onRemovePeriod?: (target: string) => void;
  theme: "dark" | "light";
}

const DEFAULT_ACCOUNT_WIDTH = 340;
const MIN_ACCOUNT_WIDTH = 120;
const MIN_PERIOD_WIDTH = 85;

interface PeriodDropdownProps {
  value: string;
  currency: string;
  isPending?: boolean;
  options: string[];
  onSelect: (period: string) => void;
  isDark: boolean;
  locale: string;
}

function PeriodDropdown({
  value,
  currency,
  isPending = false,
  options,
  onSelect,
  isDark,
  locale,
}: PeriodDropdownProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState<{ top: number; right: number }>({
    top: 0,
    right: 0,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleResize = () => setOpen(false);
    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      setPos({
        top: rect.bottom + 4,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    setSearch("");
    setOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((p) => p.toLowerCase().includes(q));
  }, [options, search]);

  const mutedText = isDark ? "text-stone-400" : "text-stone-500";
  const label = isPending
    ? locale === "en"
      ? "Select period…"
      : "Pilih periode…"
    : `${value} (${currency})`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={locale === "en" ? "Select period" : "Pilih periode"}
        className={`inline-flex min-w-0 max-w-full cursor-pointer items-center justify-end gap-1 py-0.5 font-mono text-[11px] font-semibold normal-case tracking-normal transition-colors ${
          isPending
            ? `italic ${mutedText}`
            : isDark
              ? "text-stone-200 hover:text-white"
              : "text-stone-800 hover:text-black"
        }`}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className={`h-3 w-3 shrink-0 ${mutedText}`} />
      </button>

      {open && (
        <div
          ref={panelRef}
          style={{ top: `${pos.top}px`, right: `${pos.right}px` }}
          className={`fixed z-50 w-44 border text-left font-normal normal-case tracking-normal shadow-lg ${
            isDark
              ? "border-stone-700 bg-stone-950 text-stone-100"
              : "border-stone-300 bg-white text-stone-900"
          }`}
        >
          <div
            className={`relative border-b ${
              isDark ? "border-stone-800" : "border-stone-200"
            }`}
          >
            <Search
              className={`pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 ${mutedText}`}
            />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === "en" ? "Search period…" : "Cari periode…"}
              className={`w-full bg-transparent py-1.5 pl-6 pr-2 font-mono text-[11px] outline-none ${
                isDark
                  ? "text-stone-100 placeholder:text-stone-500"
                  : "text-stone-900 placeholder:text-stone-400"
              }`}
            />
          </div>
          <div role="listbox" className="max-h-48 overflow-y-auto py-1">
            {filtered.length > 0 ? (
              filtered.map((p) => {
                const isSelected = !isPending && p === value;
                return (
                  <button
                    key={p}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setOpen(false);
                      onSelect(p);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                      isSelected
                        ? isDark
                          ? "bg-stone-800 font-semibold text-white"
                          : "bg-stone-200 font-semibold text-stone-900"
                        : isDark
                          ? "hover:bg-stone-900"
                          : "hover:bg-stone-100"
                    }`}
                  >
                    <span>{p}</span>
                  </button>
                );
              })
            ) : (
              <div className={`px-2.5 py-2 text-[11px] ${mutedText}`}>
                {locale === "en" ? "No period found" : "Tidak ada periode"}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function AccountLabel({
  text,
  className = "",
  grow = true,
}: {
  text: string;
  className?: string;
  grow?: boolean;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const syncTitle = () => {
      if (el.scrollWidth > el.clientWidth + 1) {
        el.title = text;
      } else {
        el.removeAttribute("title");
      }
    };
    syncTitle();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncTitle);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncTitle);
    return () => window.removeEventListener("resize", syncTitle);
  }, [text]);

  return (
    <span
      ref={ref}
      className={`block min-w-0 truncate ${grow ? "flex-1" : ""} ${className}`}
    >
      {text}
    </span>
  );
}

function compactKey(raw: string | null | undefined): string {
  return (raw || "").replace(/[\s,()_-]+/g, "").toLowerCase();
}

function buildLookupMap(
  items: FinancialStatementItem[],
): Map<string, FinancialStatementItem> {
  const map = new Map<string, FinancialStatementItem>();
  for (const it of items) {
    const ck = compactKey(it.rawKey);
    if (ck) {
      map.set(`raw:${ck}`, it);
    }
    if (it.accountCode) {
      const codeKey = `code:${it.accountCode}`;
      if (!map.has(codeKey)) {
        map.set(codeKey, it);
      }
    }
  }
  return map;
}

function findMatchingItem(
  map: Map<string, FinancialStatementItem>,
  base: FinancialStatementItem,
): FinancialStatementItem | undefined {
  const ck = compactKey(base.rawKey);
  if (ck) {
    const byRaw = map.get(`raw:${ck}`);
    if (byRaw) return byRaw;
  }
  if (base.accountCode) {
    return map.get(`code:${base.accountCode}`);
  }
  return undefined;
}

function filterTree(
  nodes: StatementTreeNode[],
  query: string,
  hideZero: boolean,
  isNonZeroInAnyColumn: (item: FinancialStatementItem) => boolean,
): StatementTreeNode[] {
  const q = query.trim().toLowerCase();
  const out: StatementTreeNode[] = [];

  for (const node of nodes) {
    const filteredChildren = filterTree(
      node.children,
      query,
      hideZero,
      isNonZeroInAnyColumn,
    );
    const it = node.item;
    const isZero = !isNonZeroInAnyColumn(it);
    const matchesQuery =
      !q ||
      it.labelId.toLowerCase().includes(q) ||
      it.labelEn.toLowerCase().includes(q) ||
      it.rawKey.toLowerCase().includes(q);

    if (filteredChildren.length > 0) {
      out.push({ ...node, children: filteredChildren });
      continue;
    }

    if (matchesQuery && (!hideZero || !isZero || node.children.length > 0)) {
      out.push({ ...node, children: [] });
    }
  }
  return out;
}

function countTreeNodes(nodes: StatementTreeNode[]): number {
  let total = 0;
  for (const n of nodes) {
    total += 1 + countTreeNodes(n.children);
  }
  return total;
}

export function FinancialStatementAccordion({
  sections,
  currency,
  displayMode = "native",
  periodLabel,
  columns,
  availablePeriods = [],
  onAddColumn,
  onSelectPeriod,
  onRemovePeriod,
  theme,
}: FinancialStatementTableProps) {
  const { locale, m } = useI18n();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [colWidths, setColWidths] = useState<number[] | null>(null);
  const [resizingDivider, setResizingDivider] = useState<number | null>(null);
  const headerRowRef = useRef<HTMLTableRowElement | null>(null);
  const hideZero = true;
  const isDark = theme === "dark";

  const activeColumns = useMemo<StatementPeriodColumn[]>(() => {
    if (columns && columns.length > 0) return columns;
    const map: Partial<Record<StatementType, FinancialStatementItem[]>> = {};
    for (const s of sections) {
      map[s.statementType] = s.items;
    }
    return [
      {
        periodLabel: periodLabel || "",
        currency,
        itemsByStatement: map,
      },
    ];
  }, [columns, sections, periodLabel, currency]);

  const columnLookups = useMemo(() => {
    return activeColumns.map((col) => {
      const byStmt = new Map<
        StatementType,
        Map<string, FinancialStatementItem>
      >();
      const types: StatementType[] = [
        "balance_sheet",
        "income_statement",
        "cash_flow",
        "equity_change",
        "note",
      ];
      for (const st of types) {
        const items = col.itemsByStatement[st];
        if (items && items.length > 0) {
          byStmt.set(st, buildLookupMap(items));
        }
      }
      return byStmt;
    });
  }, [activeColumns]);

  const builtSections = useMemo(() => {
    return sections
      .filter((s) => s.items.length > 0)
      .map((s) => {
        const isNonZeroInAnyColumn = (
          item: FinancialStatementItem,
        ): boolean => {
          if (item.amount !== 0 && item.amount !== null) return true;
          for (const byStmt of columnLookups) {
            const lookup = byStmt.get(s.statementType);
            if (!lookup) continue;
            const matched = findMatchingItem(lookup, item);
            if (matched && matched.amount !== 0 && matched.amount !== null) {
              return true;
            }
          }
          return false;
        };
        const fullTree = buildStatementTree(s.statementType, s.items);
        const visibleTree = filterTree(
          fullTree,
          query,
          hideZero,
          isNonZeroInAnyColumn,
        );
        const previewNode = fullTree.find((n) => isNonZeroInAnyColumn(n.item));
        return {
          ...s,
          sectionId: `section-${s.statementType}`,
          fullTree,
          visibleTree,
          visibleCount: countTreeNodes(visibleTree),
          previewNode,
        };
      });
  }, [sections, query, columnLookups]);

  const colCount = 1 + activeColumns.length;
  const isSearching = query.trim().length > 0;

  const hasPendingColumn = useMemo(
    () => activeColumns.some((c) => c.isPending),
    [activeColumns],
  );

  const uniqueAvailablePeriods = useMemo(
    () => Array.from(new Set(availablePeriods)),
    [availablePeriods],
  );

  const selectedPeriodSet = useMemo(
    () =>
      new Set(
        activeColumns
          .filter((c) => !c.isPending && c.periodLabel)
          .map((c) => c.periodLabel.toUpperCase()),
      ),
    [activeColumns],
  );

  const hasRemainingAvailable = useMemo(
    () =>
      uniqueAvailablePeriods.some(
        (p) => !selectedPeriodSet.has(p.toUpperCase()),
      ),
    [uniqueAvailablePeriods, selectedPeriodSet],
  );

  const borderSub = isDark ? "border-stone-800" : "border-stone-200";
  const mutedText = isDark ? "text-stone-400" : "text-stone-500";
  const hoverRow = isDark ? "hover:bg-stone-900/70" : "hover:bg-stone-100/80";

  const toggleId = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalCols = 1 + activeColumns.length;
  const activeWidths =
    colWidths && colWidths.length === totalCols ? colWidths : null;

  const defaultAccountPx =
    totalCols <= 3 ? DEFAULT_ACCOUNT_WIDTH : totalCols <= 5 ? 260 : 200;
  const minTableWidthPx =
    MIN_ACCOUNT_WIDTH + activeColumns.length * MIN_PERIOD_WIDTH;

  const snapshotHeaderWidths = (): number[] | null => {
    const tr = headerRowRef.current;
    if (!tr) return null;
    const widths = Array.from(tr.children).map(
      (el) => el.getBoundingClientRect().width,
    );
    return widths.length === totalCols ? widths : null;
  };

  /**
   * Cascading split-pane resize:
   * - Dragging RIGHT grows col[dividerIdx] and borrows space starting from
   *   col[dividerIdx + 1], cascading rightward to col[n - 1] if a neighbor hits minWidth.
   * - Dragging LEFT grows col[dividerIdx + 1] and borrows space starting from
   *   col[dividerIdx], cascading leftward to col[0] if a neighbor hits minWidth.
   * Total width stays strictly constant so no unwanted scrollbar appears.
   */
  const applyDividerDelta = (
    baseWidths: number[],
    dividerIdx: number,
    rawDelta: number,
  ): number[] => {
    const n = baseWidths.length;
    if (dividerIdx < 0 || dividerIdx >= n - 1 || rawDelta === 0) {
      return baseWidths;
    }
    const minOf = (i: number) =>
      i === 0 ? MIN_ACCOUNT_WIDTH : MIN_PERIOD_WIDTH;
    const next = [...baseWidths];
    let remaining = Math.abs(rawDelta);
    let gained = 0;

    if (rawDelta > 0) {
      for (let j = dividerIdx + 1; j < n && remaining > 0; j += 1) {
        const avail = Math.max(0, next[j] - minOf(j));
        const take = Math.min(remaining, avail);
        next[j] -= take;
        remaining -= take;
        gained += take;
      }
      next[dividerIdx] += gained;
    } else {
      for (let j = dividerIdx; j >= 0 && remaining > 0; j -= 1) {
        const avail = Math.max(0, next[j] - minOf(j));
        const take = Math.min(remaining, avail);
        next[j] -= take;
        remaining -= take;
        gained += take;
      }
      next[dividerIdx + 1] += gained;
    }

    return next;
  };

  const toPercentages = (pxWidths: number[]): number[] => {
    const sum = pxWidths.reduce((a, b) => a + b, 0);
    if (sum <= 0) return pxWidths;
    return pxWidths.map((w) => (w / sum) * 100);
  };

  const startResize = (
    dividerIdx: number,
    e: React.MouseEvent<HTMLElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const basePx = snapshotHeaderWidths();
    if (!basePx || dividerIdx >= basePx.length - 1) return;
    const startX = e.clientX;

    setResizingDivider(dividerIdx);
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handleMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      setColWidths(toPercentages(applyDividerDelta(basePx, dividerIdx, delta)));
    };

    const handleUp = () => {
      setResizingDivider(null);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  };

  const handleResizeKeyDown = (
    dividerIdx: number,
    e: React.KeyboardEvent<HTMLElement>,
  ) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const basePx = snapshotHeaderWidths();
    if (!basePx) return;
    const step = e.shiftKey ? 32 : 12;
    const delta = e.key === "ArrowRight" ? step : -step;
    setColWidths(toPercentages(applyDividerDelta(basePx, dividerIdx, delta)));
  };

  const resetColWidths = () => {
    setColWidths(null);
  };

  const tableStyle = {
    width: "100%",
    minWidth: `${minTableWidthPx}px`,
  };

  const columnCanConvertToIdr = useMemo(
    () =>
      activeColumns.map((col) => {
        if (col.currency === "IDR") return false;
        return Object.values(col.itemsByStatement).some((arr) =>
          arr?.some(
            (it) =>
              (it.valueType === "currency" || it.valueType === "per_share") &&
              it.amountIdr !== null,
          ),
        );
      }),
    [activeColumns],
  );

  const formatCellValue = (
    col: StatementPeriodColumn,
    useIdrCol: boolean,
    item: FinancialStatementItem | undefined,
    compact = false,
  ) => {
    if (col.isLoading) return "…";
    if (col.isEmpty || !item) return "—";
    const canUseIdr = useIdrCol && item.amountIdr !== null;
    const rawVal = canUseIdr ? item.amountIdr : item.amount;
    const val = normalizeDisplaySign(rawVal, item);
    const effectiveCurrency = canUseIdr ? "IDR" : col.currency;
    if (compact) return formatMoneyCompact(val, effectiveCurrency, locale);
    return formatMoneyExact(val, effectiveCurrency, locale, item.valueType);
  };

  const renderNodeRows = (
    statementType: StatementType,
    node: StatementTreeNode,
    depth: number,
  ) => {
    const it = node.item;
    const hasChildren = node.children.length > 0;
    const isOpen = isSearching || expandedIds.has(node.id);
    const label = locale === "en" ? it.labelEn : it.labelId;
    const indentPx = 12 + depth * 18;

    const rowStyle =
      depth === 1
        ? isDark
          ? "bg-stone-900/35 font-semibold"
          : "bg-stone-50 font-semibold"
        : hasChildren
          ? isDark
            ? "bg-stone-900/15 font-medium"
            : "bg-stone-50/50 font-medium"
          : "";

    return (
      <Fragment key={node.id}>
        <tr
          className={`border-b transition-colors ${borderSub} ${rowStyle} ${
            hasChildren ? hoverRow : ""
          }`}
        >
          <td
            className={`overflow-hidden border ${borderSub} py-1.5 pr-3`}
            style={{ paddingLeft: `${indentPx}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleId(node.id)}
                aria-expanded={isOpen}
                className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 text-left"
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-red-500" />
                ) : (
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 ${mutedText}`}
                  />
                )}
                <AccountLabel text={label} className="text-xs" />
              </button>
            ) : (
              <div
                className={`flex w-full min-w-0 items-center gap-1.5 pl-5 text-xs ${
                  isDark ? "text-stone-300" : "text-stone-700"
                }`}
              >
                <AccountLabel text={label} />
              </div>
            )}
          </td>
          {activeColumns.map((col, idx) => {
            const colKey = col.id || col.periodLabel || `col-${idx}`;
            const colUseIdr =
              displayMode === "idr" &&
              col.currency !== "IDR" &&
              Boolean(columnCanConvertToIdr[idx]);
            const lookup = columnLookups[idx]?.get(statementType);
            const matched = lookup ? findMatchingItem(lookup, it) : undefined;
            return (
              <td
                key={colKey}
                className={`overflow-hidden border ${borderSub} py-1.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                  col.isEmpty ? mutedText : ""
                }`}
              >
                {formatCellValue(col, colUseIdr, matched, false)}
              </td>
            );
          })}
        </tr>
        {hasChildren &&
          isOpen &&
          node.children.map((child) =>
            renderNodeRows(statementType, child, depth + 1),
          )}
      </Fragment>
    );
  };

  return (
    <div className="space-y-2">
      {/* Compact search only */}
      <div className="flex justify-end px-1">
        <div className="relative w-full sm:w-56">
          <Search
            className={`pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedText}`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={m.financials.filterRowPlaceholder}
            className={`w-full border-b bg-transparent py-1 pl-7 pr-2 text-xs outline-none transition-colors ${
              isDark
                ? "border-stone-700 text-stone-100 placeholder:text-stone-500 focus:border-red-500"
                : "border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-stone-900"
            }`}
          />
        </div>
      </div>

      {/* Pure Unified Tree Table with overlay '+' button */}
      <div className="relative">
        <div className="overflow-x-auto pb-2">
          <table
            style={tableStyle}
            className={`w-full table-fixed border-collapse border text-xs ${borderSub}`}
          >
            <colgroup>
              <col
                style={{
                  width: activeWidths
                    ? `${activeWidths[0]}%`
                    : `${defaultAccountPx}px`,
                }}
              />
              {activeColumns.map((col, idx) => {
                const colKey = col.id || col.periodLabel || `col-${idx}`;
                const customPct = activeWidths
                  ? activeWidths[idx + 1]
                  : undefined;
                return (
                  <col
                    key={colKey}
                    style={
                      customPct !== undefined
                        ? { width: `${customPct}%` }
                        : undefined
                    }
                  />
                );
              })}
            </colgroup>
            <thead>
              <tr
                ref={headerRowRef}
                className={`border-b text-[10px] font-semibold uppercase tracking-wider ${borderSub} ${
                  isDark
                    ? "bg-stone-900/70 text-stone-400"
                    : "bg-stone-100/90 text-stone-600"
                }`}
              >
                <th
                  className={`relative border ${borderSub} py-2 pl-3 pr-3 text-left`}
                >
                  <span className="block truncate">
                    {m.financials.accountCol}
                  </span>
                  <hr
                    aria-orientation="vertical"
                    aria-label={
                      locale === "en"
                        ? "Resize divider between account and first period"
                        : "Geser pembatas antara kolom akun dan periode pertama"
                    }
                    aria-valuenow={Math.round(
                      activeWidths ? activeWidths[0] : 100 / totalCols,
                    )}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    tabIndex={0}
                    onMouseDown={(e) => startResize(0, e)}
                    onKeyDown={(e) => handleResizeKeyDown(0, e)}
                    onDoubleClick={resetColWidths}
                    className={`m-0 border-0 absolute bottom-0 right-[-1px] top-0 z-10 h-full w-[7px] cursor-col-resize select-none border-r-2 bg-transparent transition-colors ${
                      resizingDivider === 0
                        ? isDark
                          ? "border-r-red-500"
                          : "border-r-stone-700"
                        : isDark
                          ? "border-r-transparent hover:border-r-red-500/70 focus-visible:border-r-red-500 focus-visible:outline-none"
                          : "border-r-transparent hover:border-r-stone-500/70 focus-visible:border-r-stone-700 focus-visible:outline-none"
                    }`}
                  />
                </th>
                {activeColumns.map((col, idx) => {
                  const colKey = col.id || col.periodLabel || `col-${idx}`;
                  const dividerIdx = idx + 1;
                  const hasNextCol = idx < activeColumns.length - 1;
                  const colUseIdr =
                    displayMode === "idr" &&
                    col.currency !== "IDR" &&
                    Boolean(columnCanConvertToIdr[idx]);
                  const colCurrency = colUseIdr ? "IDR" : col.currency;
                  const currentUpper = col.periodLabel.toUpperCase();
                  const otherSelected = new Set(
                    activeColumns
                      .filter(
                        (c, i) => i !== idx && !c.isPending && c.periodLabel,
                      )
                      .map((c) => c.periodLabel.toUpperCase()),
                  );
                  const colAvailableOpts = uniqueAvailablePeriods.filter(
                    (p) =>
                      p.toUpperCase() === currentUpper ||
                      !otherSelected.has(p.toUpperCase()),
                  );

                  return (
                    <th
                      key={colKey}
                      className={`relative border ${borderSub} py-1.5 px-2.5 text-right whitespace-nowrap`}
                    >
                      <div className="flex items-center justify-end gap-1 overflow-hidden">
                        {col.isLoading && (
                          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                        )}
                        {onSelectPeriod ? (
                          <PeriodDropdown
                            value={col.periodLabel}
                            currency={colCurrency}
                            isPending={col.isPending}
                            options={colAvailableOpts}
                            onSelect={(period) =>
                              onSelectPeriod(colKey, period)
                            }
                            isDark={isDark}
                            locale={locale}
                          />
                        ) : (
                          <span className="truncate font-mono text-[11px]">
                            {col.periodLabel
                              ? `${col.periodLabel} (${colCurrency})`
                              : colCurrency}
                          </span>
                        )}
                        {col.removable && onRemovePeriod && (
                          <button
                            type="button"
                            onClick={() => onRemovePeriod(colKey)}
                            title={
                              col.isPending
                                ? locale === "en"
                                  ? "Cancel column"
                                  : "Batalkan kolom"
                                : locale === "en"
                                  ? `Remove ${col.periodLabel}`
                                  : `Hapus ${col.periodLabel}`
                            }
                            aria-label={
                              col.isPending
                                ? locale === "en"
                                  ? "Cancel column"
                                  : "Batalkan kolom"
                                : locale === "en"
                                  ? `Remove ${col.periodLabel}`
                                  : `Hapus ${col.periodLabel}`
                            }
                            className={`shrink-0 cursor-pointer rounded p-0.5 transition-colors hover:text-red-500 ${mutedText}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {hasNextCol && (
                        <hr
                          aria-orientation="vertical"
                          aria-label={
                            locale === "en"
                              ? `Resize divider after ${colKey}`
                              : `Geser pembatas setelah ${colKey}`
                          }
                          aria-valuenow={Math.round(
                            activeWidths
                              ? activeWidths[dividerIdx]
                              : 100 / totalCols,
                          )}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          tabIndex={0}
                          onMouseDown={(e) => startResize(dividerIdx, e)}
                          onKeyDown={(e) => handleResizeKeyDown(dividerIdx, e)}
                          onDoubleClick={resetColWidths}
                          className={`m-0 border-0 absolute bottom-0 right-[-1px] top-0 z-10 h-full w-[7px] cursor-col-resize select-none border-r-2 bg-transparent transition-colors ${
                            resizingDivider === dividerIdx
                              ? isDark
                                ? "border-r-red-500"
                                : "border-r-stone-700"
                              : isDark
                                ? "border-r-transparent hover:border-r-red-500/70 focus-visible:border-r-red-500 focus-visible:outline-none"
                                : "border-r-transparent hover:border-r-stone-500/70 focus-visible:border-r-stone-700 focus-visible:outline-none"
                          }`}
                        />
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {builtSections.map((sec) => {
                const isSecOpen = isSearching || expandedIds.has(sec.sectionId);
                if (isSearching && sec.visibleTree.length === 0) return null;
                const prev = sec.previewNode?.item;

                return (
                  <Fragment key={sec.sectionId}>
                    {/* Level 0: Statement Section Row */}
                    <tr
                      className={`border-b transition-colors ${borderSub} ${hoverRow} ${
                        isDark
                          ? "bg-stone-900/60 font-bold text-stone-100"
                          : "bg-stone-100/70 font-bold text-stone-900"
                      }`}
                    >
                      <td
                        className={`overflow-hidden border ${borderSub} py-2 pl-2 pr-3`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleId(sec.sectionId)}
                          aria-expanded={isSecOpen}
                          className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 text-left"
                        >
                          {isSecOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-red-500" />
                          ) : (
                            <ChevronRight
                              className={`h-3.5 w-3.5 shrink-0 ${mutedText}`}
                            />
                          )}
                          <AccountLabel
                            text={sec.title}
                            grow={false}
                            className="text-xs"
                          />
                          <span
                            className={`ml-0.5 shrink-0 text-[10px] font-normal ${mutedText}`}
                          >
                            ({sec.visibleCount})
                          </span>
                        </button>
                      </td>
                      {activeColumns.map((col, idx) => {
                        const colKey =
                          col.id || col.periodLabel || `col-${idx}`;
                        const colUseIdr =
                          displayMode === "idr" &&
                          col.currency !== "IDR" &&
                          Boolean(columnCanConvertToIdr[idx]);
                        const lookup = columnLookups[idx]?.get(
                          sec.statementType,
                        );
                        const matchedPrev =
                          prev && lookup
                            ? findMatchingItem(lookup, prev)
                            : undefined;

                        return (
                          <td
                            key={colKey}
                            className={`overflow-hidden border ${borderSub} py-2 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                              isSecOpen ? "opacity-0" : ""
                            } ${col.isEmpty ? mutedText : ""}`}
                          >
                            {prev && !isSecOpen
                              ? formatCellValue(
                                  col,
                                  colUseIdr,
                                  matchedPrev,
                                  true,
                                )
                              : ""}
                          </td>
                        );
                      })}
                    </tr>

                    {isSecOpen &&
                      sec.visibleTree.map((node) =>
                        renderNodeRows(sec.statementType, node, 1),
                      )}
                  </Fragment>
                );
              })}

              {isSearching &&
                builtSections.every((s) => s.visibleTree.length === 0) && (
                  <tr>
                    <td
                      colSpan={colCount}
                      className={`border ${borderSub} py-6 text-center text-xs ${mutedText}`}
                    >
                      {m.financials.noMatchingRows}
                    </td>
                  </tr>
                )}
            </tbody>
          </table>
        </div>

        {onAddColumn && (
          <button
            type="button"
            disabled={hasPendingColumn || !hasRemainingAvailable}
            onClick={onAddColumn}
            title={
              hasPendingColumn
                ? locale === "en"
                  ? "Select a period in the new column first"
                  : "Pilih periode pada kolom baru terlebih dahulu"
                : !hasRemainingAvailable
                  ? locale === "en"
                    ? "All available periods are already displayed"
                    : "Semua periode tersedia sudah ditampilkan"
                  : locale === "en"
                    ? "Add period column"
                    : "Tambah kolom periode"
            }
            aria-label={
              locale === "en" ? "Add period column" : "Tambah kolom periode"
            }
            className={`absolute -right-2.5 top-[7px] z-20 inline-flex h-5 w-5 items-center justify-center rounded-full border shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              isDark
                ? "border-stone-700 bg-stone-900 text-stone-300 enabled:cursor-pointer enabled:hover:border-red-500 enabled:hover:text-stone-100"
                : "border-stone-300 bg-white text-stone-600 enabled:cursor-pointer enabled:hover:border-stone-900 enabled:hover:text-stone-900"
            }`}
          >
            <Plus className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
