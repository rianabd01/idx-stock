"use client";

import { AlertTriangle, ArrowLeft, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { fetchFinancialDetail, fetchIssuers } from "../services/financialsApi";
import type { FinancialDetailResponse, IssuerListItem } from "../types";
import {
  getRequiredPrerequisitePeriods,
  type MetricsPeriodMode,
  type PeriodStatementsEntry,
} from "./computeMetrics";
import { FinancialMetricsTable } from "./FinancialMetricsTable";
import {
  FinancialStatementAccordion,
  type StatementPeriodColumn,
} from "./FinancialStatementAccordion";

interface FinancialsPageProps {
  theme?: "dark" | "light";
  selectedTicker?: string | null;
  onSelectTicker?: (ticker: string | null) => void;
}

export function FinancialsPage({
  theme = "dark",
  selectedTicker = null,
  onSelectTicker,
}: FinancialsPageProps) {
  const { m } = useI18n();
  const isDark = theme === "dark";

  const [issuers, setIssuers] = useState<IssuerListItem[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("all");
  const [onlyWithReports, setOnlyWithReports] = useState(false);

  const [displayMode, setDisplayMode] = useState<"native" | "idr">("native");
  const [metricsPeriodMode, setMetricsPeriodMode] =
    useState<MetricsPeriodMode>("ytd");
  const [metricsPeriod, setMetricsPeriod] = useState<string | null>(null);
  const [detail, setDetail] = useState<FinancialDetailResponse | null>(null);
  const [columns, setColumns] = useState<StatementPeriodColumn[]>([]);
  const [periodMap, setPeriodMap] = useState<
    Record<string, PeriodStatementsEntry>
  >({});
  const [isLoadingPrereq, setIsLoadingPrereq] = useState(false);
  const nextColIdRef = useRef(1);
  const attemptedPeriodsRef = useRef<Set<string>>(new Set());
  const activeTickerRef = useRef<string | null>(selectedTicker);
  const colAbortMapRef = useRef<Map<string, AbortController>>(new Map());
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailMissing, setDetailMissing] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingList(true);
    setListError(null);
    fetchIssuers({}, controller.signal)
      .then((res) => {
        setIssuers(res.items);
        setSectors(res.sectors);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setListError(m.financials.loadError);
      })
      .finally(() => setIsLoadingList(false));
    return () => controller.abort();
  }, [m.financials.loadError]);

  useEffect(() => {
    activeTickerRef.current = selectedTicker;
    for (const ctrl of colAbortMapRef.current.values()) {
      ctrl.abort();
    }
    colAbortMapRef.current.clear();

    if (!selectedTicker) {
      setDetail(null);
      setColumns([]);
      setPeriodMap({});
      setMetricsPeriodMode("ytd");
      setMetricsPeriod(null);
      setDetailMissing(false);
      setDetailError(null);
      return;
    }
    const controller = new AbortController();
    setDisplayMode("native");
    setMetricsPeriodMode("ytd");
    setMetricsPeriod(null);
    setColumns([]);
    setPeriodMap({});
    attemptedPeriodsRef.current = new Set();
    nextColIdRef.current = 1;
    setIsLoadingDetail(true);
    setDetail(null);
    setDetailMissing(false);
    setDetailError(null);
    fetchFinancialDetail(selectedTicker, undefined, controller.signal)
      .then((res) => {
        setDetail(res);
        setPeriodMap({
          [res.report.periodLabel.toUpperCase()]: {
            currency: res.report.currency,
            itemsByStatement: res.statements,
          },
        });
        setColumns([
          {
            id: "col-0",
            periodLabel: res.report.periodLabel,
            currency: res.report.currency,
            removable: false,
            itemsByStatement: res.statements,
          },
        ]);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === "AbortError") return;
        if (err instanceof Error && err.message.includes("404")) {
          setDetailMissing(true);
        } else {
          setDetailError(m.financials.detailError);
        }
      })
      .finally(() => setIsLoadingDetail(false));
    return () => {
      controller.abort();
      for (const ctrl of colAbortMapRef.current.values()) {
        ctrl.abort();
      }
      colAbortMapRef.current.clear();
    };
  }, [selectedTicker, m.financials.detailError]);

  const filteredIssuers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return issuers.filter((it) => {
      if (onlyWithReports && !it.hasFinancials) return false;
      if (sectorFilter !== "all" && it.sector !== sectorFilter) return false;
      if (
        q &&
        !it.ticker.toLowerCase().includes(q) &&
        !it.companyName.toLowerCase().includes(q) &&
        !(it.sector || "").toLowerCase().includes(q) &&
        !(it.subsector || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [issuers, query, sectorFilter, onlyWithReports]);

  const selectedMaster = useMemo(
    () =>
      selectedTicker
        ? issuers.find((it) => it.ticker === selectedTicker.toUpperCase())
        : null,
    [issuers, selectedTicker],
  );

  const handleAddEmptyColumn = () => {
    if (!detail) return;
    if (columns.some((c) => c.isPending)) return;
    const newId = `col-${nextColIdRef.current}`;
    nextColIdRef.current += 1;
    setColumns((prev) => [
      ...prev,
      {
        id: newId,
        periodLabel: "",
        currency: detail.report.currency,
        isPending: true,
        isEmpty: true,
        removable: true,
        itemsByStatement: {},
      },
    ]);
  };

  const handleSelectPeriod = (colId: string, period: string) => {
    if (!detail || !selectedTicker) return;
    const norm = period.toUpperCase();
    if (!norm) return;
    if (
      columns.some(
        (c) => c.id !== colId && c.periodLabel.toUpperCase() === norm,
      )
    ) {
      return;
    }

    const inAvailable = detail.availablePeriods.some(
      (p) => p.toUpperCase() === norm,
    );
    if (!inAvailable) {
      setColumns((prev) =>
        prev.map((col) =>
          col.id === colId
            ? {
                ...col,
                periodLabel: norm,
                currency: detail.report.currency,
                isPending: false,
                isLoading: false,
                isEmpty: true,
                itemsByStatement: {},
              }
            : col,
        ),
      );
      return;
    }

    setColumns((prev) =>
      prev.map((col) =>
        col.id === colId
          ? {
              ...col,
              periodLabel: norm,
              currency: detail.report.currency,
              isPending: false,
              isLoading: true,
              isEmpty: false,
              itemsByStatement: {},
            }
          : col,
      ),
    );

    const requestTicker = selectedTicker;
    const prevController = colAbortMapRef.current.get(colId);
    if (prevController) {
      prevController.abort();
    }
    const controller = new AbortController();
    colAbortMapRef.current.set(colId, controller);

    fetchFinancialDetail(requestTicker, norm, controller.signal)
      .then((res) => {
        if (
          controller.signal.aborted ||
          activeTickerRef.current !== requestTicker
        ) {
          return;
        }
        setPeriodMap((prev) => ({
          ...prev,
          [res.report.periodLabel.toUpperCase()]: {
            currency: res.report.currency,
            itemsByStatement: res.statements,
          },
        }));
        setColumns((prev) =>
          prev.map((col) =>
            col.id === colId && col.periodLabel === norm
              ? {
                  ...col,
                  periodLabel: res.report.periodLabel,
                  currency: res.report.currency,
                  isPending: false,
                  isLoading: false,
                  isEmpty: false,
                  itemsByStatement: res.statements,
                }
              : col,
          ),
        );
      })
      .catch((err) => {
        if (
          (err instanceof Error && err.name === "AbortError") ||
          controller.signal.aborted ||
          activeTickerRef.current !== requestTicker
        ) {
          return;
        }
        setColumns((prev) =>
          prev.map((col) =>
            col.id === colId && col.periodLabel === norm
              ? {
                  ...col,
                  isLoading: false,
                  isEmpty: true,
                }
              : col,
          ),
        );
      })
      .finally(() => {
        if (colAbortMapRef.current.get(colId) === controller) {
          colAbortMapRef.current.delete(colId);
        }
      });
  };

  const handleRemovePeriod = (colId: string) => {
    const controller = colAbortMapRef.current.get(colId);
    if (controller) {
      controller.abort();
      colAbortMapRef.current.delete(colId);
    }
    setColumns((prev) =>
      prev.filter((col) => col.removable === false || col.id !== colId),
    );
  };

  // Load all recent available periods independently for the Parameter & Rasio dashboard table
  useEffect(() => {
    if (!detail || !selectedTicker) {
      setIsLoadingPrereq(false);
      return;
    }
    const availSet = new Set(
      detail.availablePeriods.map((p) => p.toUpperCase()),
    );
    const basePeriods = detail.availablePeriods
      .slice(0, 8)
      .map((p) => p.toUpperCase());
    const targetSet = new Set<string>(basePeriods);
    for (const p of basePeriods) {
      for (const m of ["q", "ttm"] as const) {
        for (const req of getRequiredPrerequisitePeriods(p, m)) {
          const reqUpper = req.toUpperCase();
          if (availSet.has(reqUpper)) {
            targetSet.add(reqUpper);
          }
        }
      }
    }
    const targetPeriods = Array.from(targetSet);
    const missing = targetPeriods.filter(
      (p) => !periodMap[p] && !attemptedPeriodsRef.current.has(p),
    );
    if (missing.length === 0) {
      setIsLoadingPrereq(false);
      return;
    }

    for (const p of missing) {
      attemptedPeriodsRef.current.add(p);
    }

    const controller = new AbortController();
    let isSettled = false;
    setIsLoadingPrereq(true);
    Promise.all(
      missing.map((p) =>
        fetchFinancialDetail(selectedTicker, p, controller.signal)
          .then((res) => ({ key: res.report.periodLabel.toUpperCase(), res }))
          .catch(() => null),
      ),
    )
      .then((results) => {
        if (controller.signal.aborted) return;
        isSettled = true;
        const updates: Record<string, PeriodStatementsEntry> = {};
        for (const r of results) {
          if (r) {
            updates[r.key] = {
              currency: r.res.report.currency,
              itemsByStatement: r.res.statements,
            };
          }
        }
        if (Object.keys(updates).length > 0) {
          setPeriodMap((prev) => ({ ...prev, ...updates }));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingPrereq(false);
        }
      });

    return () => {
      controller.abort();
      if (!isSettled) {
        for (const p of missing) {
          attemptedPeriodsRef.current.delete(p);
        }
      }
    };
  }, [detail, selectedTicker, periodMap]);

  const metricsAvailablePeriods = useMemo<string[]>(() => {
    if (!detail) return [];
    const basePeriods = detail.availablePeriods
      .slice(0, 8)
      .map((p) => p.toUpperCase());

    if (metricsPeriodMode !== "ttm") return basePeriods;
    const eligible = basePeriods.filter((p) => {
      const req = getRequiredPrerequisitePeriods(p, "ttm");
      return req.every((r) => Boolean(periodMap[r.toUpperCase()]));
    });
    return eligible.length > 0 ? eligible : basePeriods.slice(0, 1);
  }, [detail, metricsPeriodMode, periodMap]);

  const activeMetricsPeriod =
    metricsPeriodMode === "ytd"
      ? (metricsAvailablePeriods[0] ?? "")
      : metricsPeriod && metricsAvailablePeriods.includes(metricsPeriod)
        ? metricsPeriod
        : (metricsAvailablePeriods[0] ?? "");

  const metricsColumn = useMemo<StatementPeriodColumn | null>(() => {
    if (!detail || !activeMetricsPeriod) return null;
    const entry = periodMap[activeMetricsPeriod];
    return {
      id: `metric-${activeMetricsPeriod}`,
      periodLabel: activeMetricsPeriod,
      currency: entry?.currency || detail.report.currency,
      isLoading: !entry && isLoadingPrereq,
      isEmpty: !entry && !isLoadingPrereq,
      removable: false,
      itemsByStatement: entry?.itemsByStatement || {},
    };
  }, [detail, activeMetricsPeriod, periodMap, isLoadingPrereq]);

  const mutedText = isDark ? "text-stone-400" : "text-stone-500";
  const borderColor = isDark ? "border-stone-800" : "border-stone-200";
  const hoverRow = isDark ? "hover:bg-stone-900/70" : "hover:bg-stone-50";

  // Detail View (saat emiten dipilih)
  if (selectedTicker) {
    const tickerUpper = selectedTicker.toUpperCase();
    const displayName =
      detail?.report.companyName || selectedMaster?.companyName || tickerUpper;
    const displaySector = detail?.report.sector || selectedMaster?.sector;
    const displaySubsector =
      detail?.report.subsector || selectedMaster?.subsector;

    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 md:px-8 md:py-8">
        <div>
          <button
            type="button"
            onClick={() => onSelectTicker?.("")}
            className={`inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium transition-colors hover:underline ${mutedText}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{m.financials.backToIssuers}</span>
          </button>
        </div>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                {tickerUpper}
              </h1>
              {detail?.report.periodLabel && (
                <span className={`text-xs font-medium ${mutedText}`}>
                  {detail.report.periodLabel}
                </span>
              )}
            </div>
            <p
              className={`text-sm font-medium ${isDark ? "text-stone-200" : "text-stone-800"}`}
            >
              {displayName}
            </p>
            {(displaySector || displaySubsector) && (
              <p className={`text-xs ${mutedText}`}>
                {[displaySector, displaySubsector].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          {(() => {
            const allCurrencyCols = [
              ...columns,
              ...(metricsColumn ? [metricsColumn] : []),
            ];
            const convertibleCols = allCurrencyCols.filter((c) => {
              if (c.isPending || c.currency === "IDR") return false;
              return Object.values(c.itemsByStatement).some((arr) =>
                arr?.some(
                  (it) =>
                    (it.valueType === "currency" ||
                      it.valueType === "per_share") &&
                    it.amountIdr !== null,
                ),
              );
            });
            if (convertibleCols.length === 0) return null;
            const nonIdrCurrencies = Array.from(
              new Set(convertibleCols.map((c) => c.currency)),
            );
            const hasOtherCurrency = allCurrencyCols.some(
              (c) =>
                !c.isPending &&
                (c.currency === "IDR" || !convertibleCols.includes(c)),
            );
            const nativeLabel =
              nonIdrCurrencies.length === 1 && !hasOtherCurrency
                ? nonIdrCurrencies[0]
                : m.financials.nativeCurrency;
            return (
              <select
                value={displayMode}
                onChange={(e) =>
                  setDisplayMode(e.target.value as "native" | "idr")
                }
                aria-label={m.financials.nativeCurrency}
                className={`cursor-pointer border-b bg-transparent py-1 text-xs font-medium outline-none ${
                  isDark
                    ? "border-stone-700 text-stone-100 [&>option]:bg-stone-950"
                    : "border-stone-300 text-stone-900"
                }`}
              >
                <option value="native">{nativeLabel}</option>
                <option value="idr">IDR</option>
              </select>
            );
          })()}
        </header>

        <section className="space-y-5">
          {isLoadingDetail ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16">
              <Loader2 className={`h-5 w-5 animate-spin ${mutedText}`} />
              <span className={`text-xs ${mutedText}`}>
                {m.financials.loadingDetail}
              </span>
            </div>
          ) : detailMissing ? (
            <div
              className={`border py-10 text-center text-xs ${borderColor} ${mutedText}`}
            >
              {m.financials.noReportYet}
            </div>
          ) : detailError ? (
            <div className="text-sm text-red-400">{detailError}</div>
          ) : detail ? (
            <div className="space-y-5">
              {detail.report.warnings.length > 0 && (
                <div className="flex items-start gap-1.5 text-[11px] text-amber-500">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="font-mono break-all">
                    {detail.report.warnings.join(" | ")}
                  </span>
                </div>
              )}

              <FinancialMetricsTable
                column={metricsColumn}
                availablePeriods={metricsAvailablePeriods}
                selectedPeriod={activeMetricsPeriod}
                onSelectedPeriodChange={setMetricsPeriod}
                taxonomyType={detail.report.taxonomyType}
                displayMode={displayMode}
                periodMode={metricsPeriodMode}
                onPeriodModeChange={setMetricsPeriodMode}
                periodMap={periodMap}
                isLoadingPrerequisites={isLoadingPrereq}
                theme={theme}
              />

              <div className="space-y-2">
                <h2 className="text-sm font-semibold">
                  {m.financials.sectionTitle}
                </h2>
                <FinancialStatementAccordion
                  sections={[
                    {
                      statementType: "balance_sheet",
                      title: m.financials.balanceSheet,
                      items: detail.statements.balance_sheet || [],
                    },
                    {
                      statementType: "income_statement",
                      title: m.financials.incomeStatement,
                      items: detail.statements.income_statement || [],
                    },
                    {
                      statementType: "cash_flow",
                      title: m.financials.cashFlow,
                      items: detail.statements.cash_flow || [],
                    },
                    {
                      statementType: "equity_change",
                      title: m.financials.equityChange,
                      items: detail.statements.equity_change || [],
                    },
                    {
                      statementType: "note",
                      title: m.financials.notes,
                      items: detail.statements.note || [],
                    },
                  ]}
                  currency={detail.report.currency}
                  displayMode={displayMode}
                  periodLabel={detail.report.periodLabel}
                  columns={columns}
                  availablePeriods={detail.availablePeriods}
                  onAddColumn={handleAddEmptyColumn}
                  onSelectPeriod={handleSelectPeriod}
                  onRemovePeriod={handleRemovePeriod}
                  theme={theme}
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>
    );
  }

  // Master List View (Daftar Emiten dari company_profiles)
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6 md:px-8 md:py-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold leading-tight md:text-3xl">
          {m.financials.title}
        </h1>
        <p
          className={`text-sm ${isDark ? "text-stone-300" : "text-stone-600"}`}
        >
          {m.financials.intro}
        </p>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search
            className={`pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedText}`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={m.financials.searchPlaceholder}
            className={`w-full border-b bg-transparent py-1.5 pl-8 pr-2 text-xs outline-none transition-colors ${
              isDark
                ? "border-stone-700 text-stone-100 placeholder:text-stone-500 focus:border-red-500"
                : "border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-stone-900"
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            aria-label={m.financials.sectorFilter}
            className={`cursor-pointer border-b bg-transparent py-1 outline-none ${
              isDark
                ? "border-stone-700 text-stone-100 [&>option]:bg-stone-950"
                : "border-stone-300 text-stone-900"
            }`}
          >
            <option value="all">{m.common.all}</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <label
            className={`flex cursor-pointer items-center gap-1.5 ${mutedText}`}
          >
            <input
              type="checkbox"
              checked={onlyWithReports}
              onChange={(e) => setOnlyWithReports(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-red-500"
            />
            <span>{m.financials.onlyWithReports}</span>
          </label>

          <span className={`text-[11px] ${mutedText}`}>
            {filteredIssuers.length} {m.common.issuer}
          </span>
        </div>
      </div>

      {isLoadingList ? (
        <div className="flex flex-col items-center justify-center gap-2 py-16">
          <Loader2 className={`h-5 w-5 animate-spin ${mutedText}`} />
          <span className={`text-xs ${mutedText}`}>{m.common.loading}</span>
        </div>
      ) : listError ? (
        <div className="py-4 text-sm text-red-400">{listError}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full border-collapse border ${borderColor}`}>
            <thead>
              <tr
                className={`border-b text-[10px] font-semibold uppercase tracking-wider ${borderColor} ${
                  isDark
                    ? "bg-stone-900/70 text-stone-400"
                    : "bg-stone-100/90 text-stone-600"
                }`}
              >
                <th
                  className={`w-28 border ${borderColor} py-2 px-3 text-left`}
                >
                  Ticker
                </th>
                <th className={`border ${borderColor} py-2 px-3 text-left`}>
                  {m.financials.companyNameCol}
                </th>
                <th
                  className={`hidden border ${borderColor} py-2 px-3 text-left md:table-cell`}
                >
                  {m.financials.sectorCol}
                </th>
                <th
                  className={`w-36 border ${borderColor} py-2 px-3 text-left`}
                >
                  {m.financials.reportCol}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredIssuers.map((it) => (
                <tr
                  key={it.ticker}
                  onClick={() => onSelectTicker?.(it.ticker)}
                  className={`cursor-pointer border-b transition-colors ${borderColor} ${hoverRow}`}
                >
                  <td
                    className={`border ${borderColor} py-2 px-3 text-xs font-bold tracking-tight whitespace-nowrap`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTicker?.(it.ticker);
                      }}
                      className="cursor-pointer text-left hover:text-red-500"
                    >
                      {it.ticker}
                    </button>
                  </td>
                  <td className={`border ${borderColor} py-2 px-3 text-xs`}>
                    {it.companyName}
                  </td>
                  <td
                    className={`hidden border ${borderColor} py-2 px-3 text-xs md:table-cell ${mutedText}`}
                  >
                    {it.sector || "—"}
                  </td>
                  <td
                    className={`border ${borderColor} py-2 px-3 text-xs whitespace-nowrap`}
                  >
                    {it.hasFinancials ? (
                      <span className="font-mono">{it.latestPeriod}</span>
                    ) : (
                      <span className={mutedText}>—</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredIssuers.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className={`border ${borderColor} py-12 text-center text-xs ${mutedText}`}
                  >
                    {m.financials.empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
