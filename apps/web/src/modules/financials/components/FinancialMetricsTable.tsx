"use client";

import { Fragment, useMemo } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import {
  type ComputedMetricGroup,
  type ComputedMetricRow,
  computeMetricsForPeriod,
  getRequiredPrerequisitePeriods,
  type MetricsPeriodMode,
  type PeriodStatementsEntry,
} from "./computeMetrics";
import type { StatementPeriodColumn } from "./FinancialStatementAccordion";
import { formatMoneyExact } from "./formatters";

interface FinancialMetricsTableProps {
  column: StatementPeriodColumn | null;
  availablePeriods: string[];
  selectedPeriod: string;
  onSelectedPeriodChange: (period: string) => void;
  taxonomyType?: string;
  displayMode: "native" | "idr";
  periodMode: MetricsPeriodMode;
  onPeriodModeChange: (mode: MetricsPeriodMode) => void;
  periodMap: Record<string, PeriodStatementsEntry>;
  isLoadingPrerequisites?: boolean;
  theme: "dark" | "light";
}

const MODE_OPTIONS: Array<{
  id: MetricsPeriodMode;
  labelId: string;
  labelEn: string;
  titleId: string;
  titleEn: string;
}> = [
  {
    id: "ytd",
    labelId: "YTD",
    labelEn: "YTD",
    titleId:
      "Kumulatif tahun berjalan (bawaan BEI); rasio imbal hasil disetahunkan",
    titleEn: "Year-to-date cumulative (IDX native); return ratios annualized",
  },
  {
    id: "q",
    labelId: "Q",
    labelEn: "Q",
    titleId:
      "Kuartal murni 3 bulan (selisih dari kuartal sebelumnya); rasio imbal hasil ×4",
    titleEn:
      "Standalone 3-month quarter (delta vs prior quarter); return ratios ×4",
  },
  {
    id: "ttm",
    labelId: "TTM",
    labelEn: "TTM",
    titleId:
      "12 bulan terakhir (FY tahun lalu + periode ini − periode sama tahun lalu)",
    titleEn:
      "Trailing 12 months (prior FY + current period − prior year same period)",
  },
];

function formatMetricValue(
  row: ComputedMetricRow | undefined,
  locale: "id" | "en",
): string {
  if (!row || row.value === null || Number.isNaN(row.value)) return "—";
  return formatMoneyExact(row.value, row.currency, locale, row.valueType);
}

const LEFT_GROUP_IDS = new Set(["profitability", "returns"]);

export function FinancialMetricsTable({
  column,
  availablePeriods,
  selectedPeriod,
  onSelectedPeriodChange,
  taxonomyType,
  displayMode,
  periodMode,
  onPeriodModeChange,
  periodMap,
  isLoadingPrerequisites = false,
  theme,
}: FinancialMetricsTableProps) {
  const { locale } = useI18n();
  const isDark = theme === "dark";

  const { groups, missing } = useMemo(() => {
    if (!column || column.isPending || column.isEmpty || column.isLoading) {
      return { groups: null, missing: [] as string[] };
    }
    const req = getRequiredPrerequisitePeriods(column.periodLabel, periodMode);
    const missingList = req.filter((p) => !periodMap[p]);
    if (missingList.length > 0) {
      return { groups: null, missing: missingList };
    }
    const computed = computeMetricsForPeriod({
      itemsByStatement: column.itemsByStatement,
      periodLabel: column.periodLabel,
      currency: column.currency,
      taxonomyType,
      useIdr: displayMode === "idr",
      periodMode,
      periodMap,
    });
    return { groups: computed, missing: [] as string[] };
  }, [column, taxonomyType, displayMode, periodMode, periodMap]);

  // Keep rows visible (with '—') if Q/TTM prerequisite periods are missing
  const displayGroups = useMemo<ComputedMetricGroup[]>(() => {
    if (groups && groups.length > 0) return groups;
    if (!column || column.isPending || column.isEmpty || column.isLoading) {
      return [];
    }
    return computeMetricsForPeriod({
      itemsByStatement: column.itemsByStatement,
      periodLabel: column.periodLabel,
      currency: column.currency,
      taxonomyType,
      useIdr: displayMode === "idr",
      periodMode: "ytd",
    });
  }, [groups, column, taxonomyType, displayMode]);

  const activeCurrency = useMemo(() => {
    const fallback = column?.currency ?? "";
    if (!groups) return fallback;
    const seen = new Set<string>();
    for (const g of groups) {
      for (const r of g.rows) {
        if (
          r.value !== null &&
          (r.valueType === "currency" || r.valueType === "per_share")
        ) {
          seen.add(r.currency);
        }
      }
    }
    return seen.size > 0 ? Array.from(seen).join(" / ") : fallback;
  }, [groups, column?.currency]);

  if (!column || displayGroups.length === 0) return null;

  const leftGroups = displayGroups.filter((g) => LEFT_GROUP_IDS.has(g.id));
  const rightGroups = displayGroups.filter((g) => !LEFT_GROUP_IDS.has(g.id));

  const borderSub = isDark ? "border-stone-800" : "border-stone-200";
  const mutedText = isDark ? "text-stone-400" : "text-stone-500";
  const groupBg = isDark
    ? "bg-stone-900/50 text-stone-300"
    : "bg-stone-100/80 text-stone-700";

  const hasMissing = missing.length > 0;
  const isValueLoading =
    column.isLoading || (isLoadingPrerequisites && hasMissing);

  const renderGroupTable = (tableGroups: ComputedMetricGroup[]) => (
    <table className={`w-full border-collapse border text-xs ${borderSub}`}>
      <tbody>
        {tableGroups.map((group) => {
          const groupTitle = locale === "en" ? group.labelEn : group.labelId;
          return (
            <Fragment key={group.id}>
              <tr className={`border-b ${borderSub} ${groupBg}`}>
                <td
                  colSpan={2}
                  className={`border ${borderSub} py-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider`}
                >
                  {groupTitle}
                </td>
              </tr>
              {group.rows.map((row) => {
                const label = locale === "en" ? row.labelEn : row.labelId;
                const val = hasMissing ? undefined : row;
                return (
                  <tr key={row.key} className={`border-b ${borderSub}`}>
                    <td
                      title={row.formula}
                      className={`border ${borderSub} py-1.5 px-3 text-xs ${
                        isDark ? "text-stone-300" : "text-stone-700"
                      }`}
                    >
                      {label}
                    </td>
                    <td
                      className={`w-36 border ${borderSub} py-1.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                        hasMissing || !val || val.value === null
                          ? mutedText
                          : "font-medium"
                      }`}
                    >
                      {isValueLoading ? "…" : formatMetricValue(val, locale)}
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );

  const formatPeriodOption = (p: string): string => {
    if (periodMode === "q" && p.toUpperCase().endsWith("-FY")) {
      const year = p.slice(0, 4);
      return locale === "en" ? `${year}-Q4 (FY − Q3)` : `${year}-Q4 (FY − Q3)`;
    }
    return p;
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            {locale === "en" ? "Key Parameters & Ratios" : "Parameter & Rasio"}
          </h2>
          <span className={`font-mono text-[11px] ${mutedText}`}>
            {activeCurrency}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {periodMode === "ytd" ? (
            <span className={`font-mono text-[11px] font-medium ${mutedText}`}>
              {selectedPeriod}
            </span>
          ) : (
            availablePeriods.length > 0 && (
              <select
                value={selectedPeriod}
                onChange={(e) => onSelectedPeriodChange(e.target.value)}
                aria-label={
                  locale === "en" ? "Metrics period" : "Periode parameter"
                }
                className={`cursor-pointer border-b bg-transparent py-0.5 font-mono text-[11px] font-medium outline-none ${
                  isDark
                    ? "border-stone-700 text-stone-100 [&>option]:bg-stone-950"
                    : "border-stone-300 text-stone-900"
                }`}
              >
                {availablePeriods.map((p) => (
                  <option key={p} value={p}>
                    {formatPeriodOption(p)}
                  </option>
                ))}
              </select>
            )
          )}

          <div
            role="tablist"
            aria-label={
              locale === "en" ? "Ratio period basis" : "Basis periode rasio"
            }
            className="inline-flex items-center gap-1 text-xs"
          >
            {MODE_OPTIONS.map((opt) => {
              const active = periodMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={locale === "en" ? opt.titleEn : opt.titleId}
                  onClick={() => onPeriodModeChange(opt.id)}
                  className={`cursor-pointer border-b-2 px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                    active
                      ? isDark
                        ? "border-red-500 text-stone-100"
                        : "border-stone-900 text-stone-900"
                      : `border-transparent ${mutedText} hover:text-stone-300`
                  }`}
                >
                  {locale === "en" ? opt.labelEn : opt.labelId}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {hasMissing && !isLoadingPrerequisites && (
        <div className={`text-[11px] ${mutedText}`}>
          {locale === "en"
            ? `Needs ${missing.join(", ")} to calculate ${periodMode.toUpperCase()} for ${column.periodLabel}.`
            : `Perlu ${missing.join(", ")} untuk menghitung ${periodMode.toUpperCase()} periode ${column.periodLabel}.`}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <div>{renderGroupTable(leftGroups)}</div>
        <div>{renderGroupTable(rightGroups)}</div>
      </div>
    </div>
  );
}
