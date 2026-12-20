import type { FinancialStatementItem, StatementType } from "../types";

export type MetricValueType = "currency" | "percent" | "ratio" | "per_share";
export type MetricsPeriodMode = "ytd" | "q" | "ttm";

export interface PeriodStatementsEntry {
  currency: string;
  itemsByStatement: Partial<Record<StatementType, FinancialStatementItem[]>>;
}

export interface ComputedMetricRow {
  key: string;
  labelId: string;
  labelEn: string;
  value: number | null;
  valueType: MetricValueType;
  currency: string;
  formula: string;
}

export interface ComputedMetricGroup {
  id: string;
  labelId: string;
  labelEn: string;
  previewKey: string;
  rows: ComputedMetricRow[];
}

export interface ComputeMetricsInput {
  itemsByStatement: Partial<Record<StatementType, FinancialStatementItem[]>>;
  periodLabel: string;
  currency: string;
  taxonomyType?: string;
  useIdr?: boolean;
  periodMode?: MetricsPeriodMode;
  periodMap?: Record<string, PeriodStatementsEntry>;
}

export function parsePeriodLabel(
  periodLabel: string,
): { year: number; quarter: "Q1" | "Q2" | "Q3" | "FY" } | null {
  const m = /^(\d{4})-(Q1|Q2|Q3|FY)$/i.exec(periodLabel.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    quarter: m[2].toUpperCase() as "Q1" | "Q2" | "Q3" | "FY",
  };
}

/**
 * Returns additional period labels required to compute Q (standalone 3M) or TTM (12M)
 * flow metrics for a given target period.
 */
export function getRequiredPrerequisitePeriods(
  periodLabel: string,
  mode: MetricsPeriodMode,
): string[] {
  const parsed = parsePeriodLabel(periodLabel);
  if (!parsed || mode === "ytd") return [];
  const { year, quarter } = parsed;

  if (mode === "q") {
    if (quarter === "Q1") return [];
    if (quarter === "Q2") return [`${year}-Q1`];
    if (quarter === "Q3") return [`${year}-Q2`];
    return [`${year}-Q3`]; // FY standalone = Q4 = FY - Q3 YTD
  }

  // TTM
  if (quarter === "FY") return [];
  return [`${year - 1}-FY`, `${year - 1}-${quarter}`];
}

export type FlowCurrencyMode = "same" | "idr_only" | "currency_mismatch";

function buildFlowLookup(
  items: FinancialStatementItem[],
): Map<string, FinancialStatementItem> {
  const map = new Map<string, FinancialStatementItem>();
  for (const it of items) {
    const ck = compactKey(it.rawKey);
    if (ck) {
      map.set(`raw:${ck}`, it);
    } else if (it.accountCode) {
      const ak = `code:${it.accountCode}`;
      if (!map.has(ak)) map.set(ak, it);
    }
  }
  return map;
}

function canonicalFlowKey(it: FinancialStatementItem): string | null {
  const ck = compactKey(it.rawKey);
  if (ck) return `raw:${ck}`;
  if (it.accountCode) return `code:${it.accountCode}`;
  return null;
}

function periodHasFlowIdr(
  currency: string,
  isItems: FinancialStatementItem[],
  cfItems: FinancialStatementItem[],
): boolean {
  if (currency.toUpperCase() === "IDR") return true;
  const combined = [...isItems, ...cfItems];
  return combined.some(
    (it) =>
      (it.valueType === "currency" || it.valueType === "per_share") &&
      it.amountIdr !== null,
  );
}

function itemIdrValue(
  it: FinancialStatementItem | undefined,
  periodIsIdr: boolean,
): number | null {
  if (!it) return null;
  if (it.amountIdr !== null && it.amountIdr !== undefined) return it.amountIdr;
  if (periodIsIdr && it.amount !== null && it.amount !== undefined) {
    return it.amount;
  }
  return null;
}

function isFlowCandidate(it: FinancialStatementItem): boolean {
  return (
    it.periodBasis !== "instant" &&
    it.valueType !== "percent" &&
    it.valueType !== "ratio"
  );
}

function combineFlowStatement(
  targetItems: FinancialStatementItem[],
  op: (
    targetVal: number | null,
    prevVal: number | null,
    fyPrevVal: number | null,
  ) => number | null,
  options: {
    sameFlowCurrency: boolean;
    allHaveFlowIdr: boolean;
    targetIsIdr: boolean;
    prevItems?: FinancialStatementItem[];
    prevIsIdr?: boolean;
    fyPrevItems?: FinancialStatementItem[];
    fyIsIdr?: boolean;
  },
): FinancialStatementItem[] {
  const {
    sameFlowCurrency,
    allHaveFlowIdr,
    targetIsIdr,
    prevItems,
    prevIsIdr = false,
    fyPrevItems,
    fyIsIdr = false,
  } = options;
  const targetMap = buildFlowLookup(targetItems);
  const prevMap = prevItems ? buildFlowLookup(prevItems) : null;
  const fyMap = fyPrevItems ? buildFlowLookup(fyPrevItems) : null;

  // Preserve targetItems order first, then append flow tags present only in prev/fy
  const orderedKeys: string[] = [];
  const seenKeys = new Set<string>();
  const nonKeyedTargetItems: FinancialStatementItem[] = [];

  for (const it of targetItems) {
    const k = canonicalFlowKey(it);
    if (!k) {
      nonKeyedTargetItems.push(it);
      continue;
    }
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      orderedKeys.push(k);
    }
  }
  for (const extraList of [prevItems, fyPrevItems]) {
    if (!extraList) continue;
    for (const it of extraList) {
      if (!isFlowCandidate(it)) continue;
      const k = canonicalFlowKey(it);
      if (k && !seenKeys.has(k)) {
        seenKeys.add(k);
        orderedKeys.push(k);
      }
    }
  }

  const out: FinancialStatementItem[] = [];

  for (const k of orderedKeys) {
    const targetIt = targetMap.get(k);
    const prevIt = prevMap ? prevMap.get(k) : undefined;
    const fyIt = fyMap ? fyMap.get(k) : undefined;
    const baseIt = targetIt ?? fyIt ?? prevIt;
    if (!baseIt) continue;

    if (!isFlowCandidate(baseIt)) {
      if (targetIt) out.push(targetIt);
      continue;
    }

    const tAmt = targetIt === undefined ? 0 : targetIt.amount;
    const pAmt = !prevMap ? 0 : prevIt === undefined ? 0 : prevIt.amount;
    const fAmt = !fyMap ? 0 : fyIt === undefined ? 0 : fyIt.amount;

    const nextAmount = sameFlowCurrency
      ? tAmt === null || (prevMap && pAmt === null) || (fyMap && fAmt === null)
        ? null
        : op(tAmt, pAmt, fAmt)
      : null;

    let nextAmountIdr: number | null = null;
    if (allHaveFlowIdr) {
      const tIdr =
        targetIt === undefined ? 0 : itemIdrValue(targetIt, targetIsIdr);
      const pIdr = !prevMap
        ? 0
        : prevIt === undefined
          ? 0
          : itemIdrValue(prevIt, prevIsIdr);
      const fIdr = !fyMap
        ? 0
        : fyIt === undefined
          ? 0
          : itemIdrValue(fyIt, fyIsIdr);
      if (
        tIdr !== null &&
        (!prevMap || pIdr !== null) &&
        (!fyMap || fIdr !== null)
      ) {
        nextAmountIdr = op(tIdr, pIdr, fIdr);
      }
    }

    out.push({
      ...baseIt,
      amount: nextAmount,
      amountIdr: nextAmountIdr,
    });
  }

  for (const it of nonKeyedTargetItems) {
    out.push(it);
  }

  return out;
}

export interface ResolvedFlowResult {
  itemsByStatement: Partial<Record<StatementType, FinancialStatementItem[]>>;
  missingPeriods: string[];
  effectiveMonths: number;
  flowCurrencyMode: FlowCurrencyMode;
}

export function resolvePeriodFlowItems(
  input: ComputeMetricsInput,
): ResolvedFlowResult {
  const mode = input.periodMode ?? "ytd";
  const parsed = parsePeriodLabel(input.periodLabel);
  const rawMonths = inferPeriodMonths(input.periodLabel);

  if (mode === "ytd" || !parsed) {
    return {
      itemsByStatement: input.itemsByStatement,
      missingPeriods: [],
      effectiveMonths: rawMonths,
      flowCurrencyMode: "same",
    };
  }

  const req = getRequiredPrerequisitePeriods(input.periodLabel, mode);
  const map = input.periodMap || {};
  const missing = req.filter((p) => !map[p]);
  if (missing.length > 0) {
    return {
      itemsByStatement: input.itemsByStatement,
      missingPeriods: missing,
      effectiveMonths: mode === "q" ? 3 : 12,
      flowCurrencyMode: "same",
    };
  }

  if (req.length === 0) {
    return {
      itemsByStatement: input.itemsByStatement,
      missingPeriods: [],
      effectiveMonths: mode === "q" ? 3 : 12,
      flowCurrencyMode: "same",
    };
  }

  const bs = input.itemsByStatement.balance_sheet || [];
  const isTarget = input.itemsByStatement.income_statement || [];
  const cfTarget = input.itemsByStatement.cash_flow || [];
  const targetCurrency = input.currency.toUpperCase();
  const targetIsIdr = targetCurrency === "IDR";
  const targetHasFlowIdr = periodHasFlowIdr(targetCurrency, isTarget, cfTarget);

  if (mode === "q") {
    const prevEntry = map[req[0]];
    const prevIs = prevEntry.itemsByStatement.income_statement || [];
    const prevCf = prevEntry.itemsByStatement.cash_flow || [];
    const prevCurrency = prevEntry.currency.toUpperCase();
    const prevIsIdr = prevCurrency === "IDR";
    const sameFlowCurrency = prevCurrency === targetCurrency;
    const allHaveFlowIdr =
      targetHasFlowIdr && periodHasFlowIdr(prevCurrency, prevIs, prevCf);
    const flowCurrencyMode: FlowCurrencyMode = sameFlowCurrency
      ? "same"
      : allHaveFlowIdr
        ? "idr_only"
        : "currency_mismatch";

    const subOp = (t: number | null, p: number | null) =>
      t === null || p === null ? null : t - p;
    return {
      itemsByStatement: {
        ...input.itemsByStatement,
        balance_sheet: bs,
        income_statement: combineFlowStatement(isTarget, subOp, {
          sameFlowCurrency,
          allHaveFlowIdr,
          targetIsIdr,
          prevItems: prevIs,
          prevIsIdr,
        }),
        cash_flow: combineFlowStatement(cfTarget, subOp, {
          sameFlowCurrency,
          allHaveFlowIdr,
          targetIsIdr,
          prevItems: prevCf,
          prevIsIdr,
        }),
      },
      missingPeriods: [],
      effectiveMonths: 3,
      flowCurrencyMode,
    };
  }

  // TTM = FY(Y-1) + Y-Qk - (Y-1)-Qk
  const fyEntry = map[req[0]];
  const samePrevEntry = map[req[1]];
  const fyIs = fyEntry.itemsByStatement.income_statement || [];
  const fyCf = fyEntry.itemsByStatement.cash_flow || [];
  const prevIs = samePrevEntry.itemsByStatement.income_statement || [];
  const prevCf = samePrevEntry.itemsByStatement.cash_flow || [];
  const fyCurrency = fyEntry.currency.toUpperCase();
  const prevCurrency = samePrevEntry.currency.toUpperCase();
  const fyIsIdr = fyCurrency === "IDR";
  const prevIsIdr = prevCurrency === "IDR";
  const sameFlowCurrency =
    fyCurrency === targetCurrency && prevCurrency === targetCurrency;
  const allHaveFlowIdr =
    targetHasFlowIdr &&
    periodHasFlowIdr(fyCurrency, fyIs, fyCf) &&
    periodHasFlowIdr(prevCurrency, prevIs, prevCf);
  const flowCurrencyMode: FlowCurrencyMode = sameFlowCurrency
    ? "same"
    : allHaveFlowIdr
      ? "idr_only"
      : "currency_mismatch";

  const ttmOp = (t: number | null, p: number | null, fy: number | null) =>
    t === null || p === null || fy === null ? null : fy + t - p;
  return {
    itemsByStatement: {
      ...input.itemsByStatement,
      balance_sheet: bs,
      income_statement: combineFlowStatement(isTarget, ttmOp, {
        sameFlowCurrency,
        allHaveFlowIdr,
        targetIsIdr,
        prevItems: prevIs,
        prevIsIdr,
        fyPrevItems: fyIs,
        fyIsIdr,
      }),
      cash_flow: combineFlowStatement(cfTarget, ttmOp, {
        sameFlowCurrency,
        allHaveFlowIdr,
        targetIsIdr,
        prevItems: prevCf,
        prevIsIdr,
        fyPrevItems: fyCf,
        fyIsIdr,
      }),
    },
    missingPeriods: [],
    effectiveMonths: 12,
    flowCurrencyMode,
  };
}

function compactKey(raw: string | null | undefined): string {
  return (raw || "").replace(/[\s,()_-]+/g, "").toLowerCase();
}

export function inferPeriodMonths(periodLabel: string): number {
  const upper = periodLabel.toUpperCase();
  if (upper.endsWith("Q1")) return 3;
  if (upper.endsWith("Q2")) return 6;
  if (upper.endsWith("Q3")) return 9;
  return 12;
}

function pickMoney(
  item: FinancialStatementItem | undefined,
  useIdr: boolean,
): number | null {
  if (!item || item.amount === null || item.amount === undefined) return null;
  if (useIdr) {
    return item.amountIdr !== null ? item.amountIdr : null;
  }
  return item.amount;
}

function getEffectiveCurrency(
  items: FinancialStatementItem[],
  baseCurrency: string,
  useIdr: boolean,
): string {
  if (!useIdr || baseCurrency === "IDR") return baseCurrency;
  const hasIdr = items.some(
    (it) =>
      (it.valueType === "currency" || it.valueType === "per_share") &&
      it.amountIdr !== null,
  );
  return hasIdr ? "IDR" : baseCurrency;
}

function findFirst(
  items: FinancialStatementItem[],
  predicate: (it: FinancialStatementItem, k: string) => boolean,
): FinancialStatementItem | undefined {
  for (const it of items) {
    if (predicate(it, compactKey(it.rawKey))) return it;
  }
  return undefined;
}

function sumMatching(
  items: FinancialStatementItem[],
  keys: Set<string>,
  useIdr: boolean,
): number | null {
  let total = 0;
  let found = false;
  for (const it of items) {
    if (keys.has(compactKey(it.rawKey))) {
      const v = pickMoney(it, useIdr);
      if (v !== null) {
        total += v;
        found = true;
      }
    }
  }
  return found ? total : null;
}

function safePositiveDiv(
  num: number | null,
  den: number | null,
  multiplier = 1,
): number | null {
  if (
    num === null ||
    den === null ||
    !Number.isFinite(num) ||
    !Number.isFinite(den) ||
    den <= 0
  ) {
    return null;
  }
  const res = (num / den) * multiplier;
  return Number.isFinite(res) ? res : null;
}

const DEBT_LIABILITY_KEYS = new Set([
  "shorttermbankloans",
  "currentmaturitiesofbankloans",
  "longtermbankloans",
  "currentmaturitiesofbondspayable",
  "longtermbondspayable",
  "shorttermbondspayable",
  "currentmaturitiesofsukuk",
  "longtermsukuk",
  "currentmaturitiesoffinanceleaseliabilities",
  "longtermfinanceleaseliabilities",
  "currentmaturitiesofotherborrowings",
  "longtermotherborrowings",
  "shorttermotherborrowings",
  "currentmaturitiesofconsumerfinancingpayables",
  "longtermconsumerfinancingpayables",
  "shorttermconsumerfinancingpayables",
  "currentmaturitiesofnotespayable",
  "longtermnotespayable",
  "shorttermnotespayable",
  "currentmaturitiesofnonbankfinancialinstitutionsloan",
  "currentmaturitiesofnonbankfinancialinsitutionsloan",
  "longtermnonbankfinancialinstitutionsloan",
  "longtermnonbankfinancialinsitutionsloan",
  "longtermunsecuredloans",
  "convertiblebonds",
  "bondspayable",
]);

const CAPEX_KEYS = new Set([
  "paymentsforacquisitionofpropertyplantandequipment",
  "paymentsforacquisitionofpropertyandequipment",
  "paymentsforacquisitionofintangibleassets",
  "paymentsforacquisitionofminingproperties",
  "paymentsforacquisitionofexplorationandevaluationassets",
  "paymentsforacquisitionofoilandgasassets",
  "paymentsforacquisitionofplantationassets",
  "paymentsforacquisitionofinvestmentproperties",
  "paymentsforacquisitionoflandfordevelopment",
]);

const INVENTORY_KEYS = new Set([
  "currentinventories",
  "inventories",
  "currentlivestockinventories",
]);

const GIRO_KEYS = new Set([
  "currentaccountsthirdparties",
  "currentaccountsrelatedparties",
  "demanddepositsinclwadiah",
]);

const SAVING_KEYS = new Set([
  "savingsthirdparties",
  "savingsrelatedparties",
  "savingdepositsinclwadiah",
  "mudharabahsavingdepositsthirdparties",
  "mudharabahsavingdepositsrelatedparties",
]);

const TIME_DEPOSIT_KEYS = new Set([
  "timedepositsthirdparties",
  "timedepositsrelatedparties",
  "timedeposits",
  "mudharabahtimedepositsthirdparties",
  "mudharabahtimedepositsrelatedparties",
]);

const LOAN_KEYS = new Set([
  "loansthirdparties",
  "loansrelatedparties",
  "loansandshariafinancingnet",
]);

/**
 * Pure financial metrics calculator derived strictly from real statement items.
 * Kept framework-agnostic so the exact same formulas can be ported 1:1 to the API backend.
 *
 * Rules:
 * - Never fabricates missing components (returns null when required inputs are absent).
 * - Respects no-fallback FX: if useIdr=true but a period has no amountIdr, monetary
 *   metrics stay in the report's native currency.
 * - Annualizes flow numerators for ROA, ROE, ROIC, and Net Debt/EBITDA using periodMonths.
 */
export function computeMetricsForPeriod(
  input: ComputeMetricsInput,
): ComputedMetricGroup[] {
  const mode = input.periodMode ?? "ytd";
  const resolved = resolvePeriodFlowItems(input);
  if (resolved.missingPeriods.length > 0) {
    return [];
  }

  const bs = resolved.itemsByStatement.balance_sheet || [];
  const is = resolved.itemsByStatement.income_statement || [];
  const cf = resolved.itemsByStatement.cash_flow || [];
  const flowCurrencyMode = resolved.flowCurrencyMode;

  const baseIsIdr = input.currency.toUpperCase() === "IDR";
  const wantsIdr = Boolean(input.useIdr && !baseIsIdr);

  // Per-statement no-fallback currency resolution so missing IS/CF average rate
  // never hides BS metrics (and vice versa).
  const bsEffectiveCurrency = getEffectiveCurrency(
    bs,
    input.currency,
    wantsIdr,
  );
  const bsUseIdr = bsEffectiveCurrency === "IDR" && !baseIsIdr;

  const flowEffectiveCurrency =
    flowCurrencyMode === "idr_only"
      ? "IDR"
      : flowCurrencyMode === "currency_mismatch"
        ? input.currency
        : getEffectiveCurrency([...is, ...cf], input.currency, wantsIdr);
  const flowUseIdr =
    flowCurrencyMode === "idr_only"
      ? true
      : flowCurrencyMode === "currency_mismatch"
        ? false
        : flowEffectiveCurrency === "IDR" && !baseIsIdr;

  // For flow-vs-flow ratios, use IDR whenever flowCurrencyMode === "idr_only".
  const flowRatioUseIdr = flowCurrencyMode === "idr_only";
  // For mixed flow-vs-stock ratios, both numerator (flow) and denominator (BS)
  // must be in the same currency (IDR when flowCurrencyMode === "idr_only").
  const mixedStockRatioUseIdr = flowCurrencyMode === "idr_only";
  const bsHasIdrForMixed =
    baseIsIdr ||
    bs.some(
      (it) =>
        (it.valueType === "currency" || it.valueType === "per_share") &&
        it.amountIdr !== null,
    );
  const pickBsForMixed = (item: FinancialStatementItem | undefined) => {
    if (!mixedStockRatioUseIdr) return pickMoney(item, false);
    if (baseIsIdr) return item?.amountIdr ?? item?.amount ?? null;
    return bsHasIdrForMixed ? pickMoney(item, true) : null;
  };
  const pickFlowForCalc = (item: FinancialStatementItem | undefined) => {
    if (flowCurrencyMode === "currency_mismatch") return null;
    if (flowRatioUseIdr) return itemIdrValue(item, baseIsIdr);
    return pickMoney(item, false);
  };
  const pickFlowDisplay = (item: FinancialStatementItem | undefined) => {
    if (flowCurrencyMode === "currency_mismatch") return null;
    if (flowUseIdr) return itemIdrValue(item, baseIsIdr);
    return pickMoney(item, false);
  };

  const months = resolved.effectiveMonths;
  const annFactor = 12 / months;
  const annLabel =
    months < 12 ? ` × ${annFactor.toFixed(months === 9 ? 2 : 0)}` : "";
  const modeReturnsLabelId =
    mode === "ttm"
      ? "Imbal Hasil (TTM 12 Bulan)"
      : mode === "q"
        ? "Imbal Hasil (Kuartal ×4)"
        : months < 12
          ? "Imbal Hasil (Disetahunkan)"
          : "Imbal Hasil";
  const modeReturnsLabelEn =
    mode === "ttm"
      ? "Returns (TTM 12M)"
      : mode === "q"
        ? "Returns (Quarter ×4)"
        : months < 12
          ? "Returns (Annualized)"
          : "Returns";

  // Core balance sheet inputs (native always used for dimensionless ratios so
  // ratios stay valid even when a period lacks FX conversion rates)
  const totalAssetsItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.total_assets" ||
      k === "assets" ||
      k === "totalassets",
  );
  const totalLiabItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.total_liabilities" ||
      k === "liabilities" ||
      k === "totalliabilities",
  );
  const totalEquityItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.total_equity" ||
      k === "equity" ||
      k === "totalequity",
  );
  const equityParentItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.total_equity_parent" ||
      k === "equityattributabletoequityownersofparententity" ||
      k === "totalequityattributabletoequityownersofparententity" ||
      k === "totalequityparent",
  );
  const currentAssetsItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.current_assets" ||
      k === "currentassets" ||
      k === "totalcurrentassets",
  );
  const currentLiabItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.current_liabilities" ||
      k === "currentliabilities" ||
      k === "totalcurrentliabilities",
  );
  const cashItem = findFirst(
    bs,
    (it, k) =>
      it.accountCode === "bs.cash_and_equivalents" ||
      it.accountCode === "bk.cash" ||
      k === "cashandcashequivalents" ||
      k === "cash",
  );

  const totalAssetsRaw = pickMoney(totalAssetsItem, false);
  const totalLiabRaw = pickMoney(totalLiabItem, false);
  const totalEquityRaw = pickMoney(totalEquityItem, false);
  const equityParentRaw = pickMoney(equityParentItem, false) ?? totalEquityRaw;
  const currentAssetsRaw = pickMoney(currentAssetsItem, false);
  const currentLiabRaw = pickMoney(currentLiabItem, false);
  const cashRaw = pickMoney(cashItem, false);
  const cashDisplay = pickMoney(cashItem, bsUseIdr);
  const inventoryRaw = sumMatching(bs, INVENTORY_KEYS, false) ?? 0;

  // Core income statement inputs
  const revenueItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.revenue" ||
      k === "salesandrevenue" ||
      k === "revenue" ||
      k === "totalrevenue",
  );
  const grossProfitItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.gross_profit" ||
      k === "grossprofit" ||
      k === "totalgrossprofit",
  );
  const opIncomeItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.operating_income" ||
      k === "incomefromoperations" ||
      k === "profitfromoperation" ||
      k === "totalprofitfromoperation" ||
      k === "operatingprofit",
  );
  const pbtItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.profit_before_tax" ||
      k === "profitlossbeforeincometax" ||
      k === "totalprofitlossbeforetax" ||
      k === "incomebeforetax",
  );
  const taxItem = findFirst(
    is,
    (_it, k) => k === "taxbenefitexpenses" || k === "incometaxexpense",
  );
  const interestExpItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "bk.interest_expense" ||
      k === "interestandfinancecosts" ||
      k === "interestexpenses" ||
      k === "interestexpense" ||
      k === "financecosts" ||
      k === "interestprofitsharingbonusexpense",
  );
  const daItem = findFirst(
    is,
    (_it, k) =>
      k === "depreciationandamortisationexpenses" ||
      k === "depreciationexpenses" ||
      k === "depreciationandamortization",
  );
  const netIncomeTotalItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.net_income_total" ||
      k === "profitloss" ||
      k === "totalprofitloss" ||
      k === "incomefortheperiod",
  );
  const netIncomeParentItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.net_income_parent" ||
      k === "profitlossattributabletoparententity",
  );
  const epsBasicItem = findFirst(
    is,
    (it, k) =>
      it.accountCode === "is.eps_basic" ||
      k === "basicearningslosspersharefromcontinuingoperations" ||
      k === "basicearningspershare",
  );

  // Banking inputs
  const interestIncomeItem = findFirst(
    is,
    (_it, k) =>
      k === "interestincome" || k === "interestandprofitsharingincome",
  );
  const interestIncomeRaw = pickFlowForCalc(interestIncomeItem);
  const interestIncomeDisplay = pickFlowDisplay(interestIncomeItem);
  const interestExpRaw = pickFlowForCalc(interestExpItem);
  const interestExpDisplay = pickFlowDisplay(interestExpItem);

  const niiRaw =
    interestIncomeRaw !== null && interestExpRaw !== null
      ? interestIncomeRaw - interestExpRaw
      : null;
  const niiDisplay =
    interestIncomeDisplay !== null && interestExpDisplay !== null
      ? interestIncomeDisplay - interestExpDisplay
      : null;

  const giroRaw = sumMatching(bs, GIRO_KEYS, false);
  const savingRaw = sumMatching(bs, SAVING_KEYS, false);
  const timeDepRaw = sumMatching(bs, TIME_DEPOSIT_KEYS, false);
  const hasGiroAndSaving = giroRaw !== null && savingRaw !== null;
  const dpkRaw =
    giroRaw !== null || savingRaw !== null || timeDepRaw !== null
      ? (giroRaw ?? 0) + (savingRaw ?? 0) + (timeDepRaw ?? 0)
      : null;
  const giroDisplay = sumMatching(bs, GIRO_KEYS, bsUseIdr);
  const savingDisplay = sumMatching(bs, SAVING_KEYS, bsUseIdr);
  const timeDepDisplay = sumMatching(bs, TIME_DEPOSIT_KEYS, bsUseIdr);
  const dpkDisplay =
    giroDisplay !== null || savingDisplay !== null || timeDepDisplay !== null
      ? (giroDisplay ?? 0) + (savingDisplay ?? 0) + (timeDepDisplay ?? 0)
      : null;

  const loansRaw = sumMatching(bs, LOAN_KEYS, false);
  const loansDisplay = sumMatching(bs, LOAN_KEYS, bsUseIdr);

  const isBank =
    input.taxonomyType === "financesharia" ||
    (niiRaw !== null && dpkRaw !== null && loansRaw !== null);

  const totalDebtRaw = isBank
    ? null
    : sumMatching(bs, DEBT_LIABILITY_KEYS, false);
  const totalDebtDisplay = isBank
    ? null
    : sumMatching(bs, DEBT_LIABILITY_KEYS, bsUseIdr);
  const totalDebtMixed = isBank
    ? null
    : mixedStockRatioUseIdr
      ? baseIsIdr
        ? sumMatching(bs, DEBT_LIABILITY_KEYS, false)
        : bsHasIdrForMixed
          ? sumMatching(bs, DEBT_LIABILITY_KEYS, true)
          : null
      : totalDebtRaw;
  const cashMixed = pickBsForMixed(cashItem);
  const totalAssetsMixed = pickBsForMixed(totalAssetsItem);
  const totalEquityMixed = pickBsForMixed(totalEquityItem);
  const equityParentMixed =
    pickBsForMixed(equityParentItem) ?? totalEquityMixed;
  const netDebtMixed =
    totalDebtMixed !== null && cashMixed !== null
      ? totalDebtMixed - cashMixed
      : null;
  const netDebtDisplay =
    totalDebtDisplay !== null && cashDisplay !== null
      ? totalDebtDisplay - cashDisplay
      : null;

  // Derived profitability inputs
  const revenueRaw = pickFlowForCalc(revenueItem) ?? (isBank ? niiRaw : null);
  const revenueDisplay =
    pickFlowDisplay(revenueItem) ?? (isBank ? niiDisplay : null);
  const grossProfitRaw = pickFlowForCalc(grossProfitItem);
  const grossProfitDisplay = pickFlowDisplay(grossProfitItem);
  const pbtRaw = pickFlowForCalc(pbtItem);
  const pbtDisplay = pickFlowDisplay(pbtItem);
  const netIncomeTotalRaw = pickFlowForCalc(netIncomeTotalItem);
  const netIncomeParentRaw =
    pickFlowForCalc(netIncomeParentItem) ?? netIncomeTotalRaw;
  const netIncomeParentDisplay =
    pickFlowDisplay(netIncomeParentItem) ?? pickFlowDisplay(netIncomeTotalItem);

  const ebitRaw =
    pickFlowForCalc(opIncomeItem) ??
    (pbtRaw !== null && interestExpRaw !== null
      ? pbtRaw + interestExpRaw
      : pbtRaw);
  const ebitDisplay =
    pickFlowDisplay(opIncomeItem) ??
    (pbtDisplay !== null && interestExpDisplay !== null
      ? pbtDisplay + interestExpDisplay
      : pbtDisplay);
  const ebitSourceLabel = opIncomeItem
    ? "Laba Usaha langsung dari laporan"
    : "Laba Sebelum Pajak + Beban Bunga";

  // Keep signed deltas intact so Q/TTM reversals stay accurate
  const daRaw = pickFlowForCalc(daItem);
  const daDisplay = pickFlowDisplay(daItem);

  const ebitdaRaw = ebitRaw !== null && daRaw !== null ? ebitRaw + daRaw : null;
  const ebitdaDisplay =
    ebitDisplay !== null && daDisplay !== null ? ebitDisplay + daDisplay : null;

  const epsBasicDisplay = pickFlowDisplay(epsBasicItem);

  // Cash flow inputs
  const ocfItem = findFirst(
    cf,
    (it, k) =>
      it.accountCode === "cf.operating" ||
      k === "netcashflowsreceivedfromusedinoperatingactivities" ||
      k === "totalnetcashflowsreceivedfromusedinoperatingactivities",
  );
  const ocfRaw = pickFlowForCalc(ocfItem);
  const ocfDisplay = pickFlowDisplay(ocfItem);

  const sumCapex = (
    items: FinancialStatementItem[],
    useIdrMode: boolean,
  ): number | null => {
    if (flowCurrencyMode === "currency_mismatch") return null;
    let total = 0;
    let found = false;
    for (const it of items) {
      if (CAPEX_KEYS.has(compactKey(it.rawKey))) {
        const v = useIdrMode
          ? itemIdrValue(it, baseIsIdr)
          : pickMoney(it, false);
        if (v !== null) {
          total += v;
          found = true;
        }
      }
    }
    return found ? total : null;
  };
  const capexRaw = sumCapex(cf, flowRatioUseIdr);
  const capexDisplay = sumCapex(cf, flowUseIdr);
  const fcfRaw =
    ocfRaw !== null && capexRaw !== null ? ocfRaw - capexRaw : null;
  const fcfDisplay =
    ocfDisplay !== null && capexDisplay !== null
      ? ocfDisplay - capexDisplay
      : null;

  // ROIC: TaxBenefitExpenses in IDX XBRL is negative for expense, positive for benefit
  const taxRaw = pickFlowForCalc(taxItem);
  const effTaxRate =
    pbtRaw !== null && pbtRaw > 0 && taxRaw !== null
      ? Math.min(0.5, Math.max(0, -taxRaw / pbtRaw))
      : null;
  const nopatRaw =
    ebitRaw !== null && effTaxRate !== null ? ebitRaw * (1 - effTaxRate) : null;
  const investedCapitalMixed =
    totalEquityMixed !== null && totalDebtMixed !== null
      ? totalEquityMixed + totalDebtMixed
      : null;

  const groups: ComputedMetricGroup[] = [
    {
      id: "profitability",
      labelId: "Profitabilitas & Margin",
      labelEn: "Profitability & Margins",
      previewKey: "npm",
      rows: [
        {
          key: "revenue",
          labelId: isBank ? "Pendapatan Bunga Bersih (NII)" : "Pendapatan",
          labelEn: isBank ? "Net Interest Income (NII)" : "Revenue",
          value: revenueDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: isBank
            ? "Pendapatan bunga − Beban bunga"
            : "Penjualan dan pendapatan usaha",
        },
        {
          key: "gross_profit",
          labelId: "Laba Bruto",
          labelEn: "Gross Profit",
          value: grossProfitDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "Jumlah laba bruto dari laporan laba rugi",
        },
        {
          key: "ebit",
          labelId: "EBIT (Laba Usaha)",
          labelEn: "EBIT (Operating Income)",
          value: ebitDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: ebitSourceLabel,
        },
        {
          key: "da",
          labelId: "Penyusutan & Amortisasi (D&A)",
          labelEn: "Depreciation & Amortisation (D&A)",
          value: daDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula:
            "Beban penyusutan & amortisasi (— bila hanya tercatat di CALK/arus kas metode langsung)",
        },
        {
          key: "ebitda",
          labelId: "EBITDA",
          labelEn: "EBITDA",
          value: ebitdaDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "EBIT + D&A (— bila D&A tidak tersedia di laporan utama)",
        },
        {
          key: "net_income_parent",
          labelId: "Laba Bersih (Entitas Induk)",
          labelEn: "Net Income (Parent)",
          value: netIncomeParentDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "Laba (rugi) yang dapat diatribusikan ke entitas induk",
        },
        {
          key: "eps_basic",
          labelId: "EPS Dasar",
          labelEn: "Basic EPS",
          value: epsBasicDisplay,
          valueType: "per_share",
          currency: flowEffectiveCurrency,
          formula: "Laba (rugi) per saham dasar dari operasi yang dilanjutkan",
        },
        {
          key: "gpm",
          labelId: "GPM (Gross Profit Margin)",
          labelEn: "GPM (Gross Profit Margin)",
          value: safePositiveDiv(grossProfitRaw, revenueRaw, 100),
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: "(Laba Bruto / Pendapatan) × 100%",
        },
        {
          key: "opm",
          labelId: "OPM (Operating Margin)",
          labelEn: "OPM (Operating Margin)",
          value: safePositiveDiv(ebitRaw, revenueRaw, 100),
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: "(EBIT / Pendapatan) × 100%",
        },
        {
          key: "ebitda_margin",
          labelId: "EBITDA Margin",
          labelEn: "EBITDA Margin",
          value: safePositiveDiv(ebitdaRaw, revenueRaw, 100),
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: "(EBITDA / Pendapatan) × 100%",
        },
        {
          key: "npm",
          labelId: "NPM (Net Profit Margin)",
          labelEn: "NPM (Net Profit Margin)",
          value: safePositiveDiv(netIncomeParentRaw, revenueRaw, 100),
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: "(Laba Bersih Induk / Pendapatan) × 100%",
        },
      ],
    },
    {
      id: "returns",
      labelId: modeReturnsLabelId,
      labelEn: modeReturnsLabelEn,
      previewKey: "roe",
      rows: [
        {
          key: "roe",
          labelId: "ROE (Return on Equity)",
          labelEn: "ROE (Return on Equity)",
          value:
            netIncomeParentRaw !== null
              ? safePositiveDiv(
                  netIncomeParentRaw * annFactor,
                  equityParentMixed,
                  100,
                )
              : null,
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: `(Laba Bersih Induk${annLabel}) / Ekuitas Induk × 100%`,
        },
        {
          key: "roa",
          labelId: "ROA (Return on Assets)",
          labelEn: "ROA (Return on Assets)",
          value:
            netIncomeTotalRaw !== null
              ? safePositiveDiv(
                  netIncomeTotalRaw * annFactor,
                  totalAssetsMixed,
                  100,
                )
              : null,
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: `(Total Laba Bersih${annLabel}) / Total Aset × 100%`,
        },
        {
          key: "roic",
          labelId: "ROIC",
          labelEn: "ROIC",
          value:
            nopatRaw !== null && investedCapitalMixed !== null
              ? safePositiveDiv(nopatRaw * annFactor, investedCapitalMixed, 100)
              : null,
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: `(NOPAT${annLabel}) / (Total Ekuitas + Utang Berbunga) × 100%`,
        },
      ],
    },
    {
      id: "liquidity_solvency",
      labelId: "Likuiditas & Solvabilitas",
      labelEn: "Liquidity & Solvency",
      previewKey: "der",
      rows: [
        {
          key: "current_assets",
          labelId: "Aset Lancar",
          labelEn: "Current Assets",
          value: pickMoney(currentAssetsItem, bsUseIdr),
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Jumlah aset lancar dari neraca",
        },
        {
          key: "current_liabilities",
          labelId: "Liabilitas Jangka Pendek",
          labelEn: "Current Liabilities",
          value: pickMoney(currentLiabItem, bsUseIdr),
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Jumlah liabilitas jangka pendek dari neraca",
        },
        {
          key: "cash",
          labelId: "Kas & Setara Kas",
          labelEn: "Cash & Equivalents",
          value: cashDisplay,
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Kas dan setara kas dari neraca",
        },
        {
          key: "total_debt",
          labelId: "Total Utang Berbunga",
          labelEn: "Total Interest-Bearing Debt",
          value: totalDebtDisplay,
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula:
            "Utang bank + obligasi + sukuk + sewa pembiayaan + pinjaman lain (jangka pendek & panjang)",
        },
        {
          key: "net_debt",
          labelId: "Utang Bersih (Net Debt)",
          labelEn: "Net Debt",
          value: netDebtDisplay,
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Total Utang Berbunga − Kas & Setara Kas",
        },
        {
          key: "current_ratio",
          labelId: "Current Ratio",
          labelEn: "Current Ratio",
          value: safePositiveDiv(currentAssetsRaw, currentLiabRaw),
          valueType: "ratio",
          currency: bsEffectiveCurrency,
          formula: "Aset Lancar / Liabilitas Jangka Pendek",
        },
        {
          key: "quick_ratio",
          labelId: "Quick Ratio",
          labelEn: "Quick Ratio",
          value:
            currentAssetsRaw !== null
              ? safePositiveDiv(currentAssetsRaw - inventoryRaw, currentLiabRaw)
              : null,
          valueType: "ratio",
          currency: bsEffectiveCurrency,
          formula: "(Aset Lancar − Persediaan) / Liabilitas Jangka Pendek",
        },
        {
          key: "cash_ratio",
          labelId: "Cash Ratio",
          labelEn: "Cash Ratio",
          value: safePositiveDiv(cashRaw, currentLiabRaw),
          valueType: "ratio",
          currency: bsEffectiveCurrency,
          formula: "Kas & Setara Kas / Liabilitas Jangka Pendek",
        },
        {
          key: "der",
          labelId: "DER (Liabilitas / Ekuitas)",
          labelEn: "DER (Liabilities / Equity)",
          value: safePositiveDiv(totalLiabRaw, totalEquityRaw),
          valueType: "ratio",
          currency: bsEffectiveCurrency,
          formula: "Total Liabilitas / Total Ekuitas",
        },
        {
          key: "debt_to_equity",
          labelId: "Debt to Equity (Utang Berbunga)",
          labelEn: "Debt to Equity (Interest-Bearing)",
          value: safePositiveDiv(totalDebtRaw, equityParentRaw),
          valueType: "ratio",
          currency: bsEffectiveCurrency,
          formula: "Total Utang Berbunga / Ekuitas Induk",
        },
        {
          key: "dar",
          labelId: "DAR (Liabilitas / Aset)",
          labelEn: "DAR (Liabilities / Assets)",
          value: safePositiveDiv(totalLiabRaw, totalAssetsRaw, 100),
          valueType: "percent",
          currency: bsEffectiveCurrency,
          formula: "(Total Liabilitas / Total Aset) × 100%",
        },
        {
          key: "net_debt_ebitda",
          labelId: "Net Debt / EBITDA",
          labelEn: "Net Debt / EBITDA",
          value:
            netDebtMixed !== null && ebitdaRaw !== null
              ? safePositiveDiv(netDebtMixed, ebitdaRaw * annFactor)
              : null,
          valueType: "ratio",
          currency: flowEffectiveCurrency,
          formula: `Utang Bersih / (EBITDA${annLabel})`,
        },
        {
          key: "interest_coverage",
          labelId: "Interest Coverage",
          labelEn: "Interest Coverage",
          value: safePositiveDiv(ebitRaw, interestExpRaw),
          valueType: "ratio",
          currency: flowEffectiveCurrency,
          formula: "EBIT / Beban Bunga & Keuangan",
        },
      ],
    },
    {
      id: "cash_flow",
      labelId: "Arus Kas",
      labelEn: "Cash Flow",
      previewKey: "fcf",
      rows: [
        {
          key: "ocf",
          labelId: "Arus Kas Operasi (OCF)",
          labelEn: "Operating Cash Flow (OCF)",
          value: ocfDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "Arus kas bersih dari aktivitas operasi",
        },
        {
          key: "capex",
          labelId: "Belanja Modal (CapEx)",
          labelEn: "Capital Expenditure (CapEx)",
          value: capexDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula:
            "Perolehan aset tetap + aset takberwujud + properti pertambangan + eksplorasi + migas + perkebunan + properti investasi + tanah pengembangan",
        },
        {
          key: "fcf",
          labelId: "Free Cash Flow (FCF)",
          labelEn: "Free Cash Flow (FCF)",
          value: fcfDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "OCF − CapEx",
        },
        {
          key: "fcf_margin",
          labelId: "FCF Margin",
          labelEn: "FCF Margin",
          value: safePositiveDiv(fcfRaw, revenueRaw, 100),
          valueType: "percent",
          currency: flowEffectiveCurrency,
          formula: "(FCF / Pendapatan) × 100%",
        },
        {
          key: "ocf_to_ni",
          labelId: "OCF / Laba Bersih",
          labelEn: "OCF / Net Income",
          value: safePositiveDiv(ocfRaw, netIncomeTotalRaw),
          valueType: "ratio",
          currency: flowEffectiveCurrency,
          formula: "Arus Kas Operasi / Total Laba Bersih",
        },
      ],
    },
  ];

  if (isBank) {
    groups.push({
      id: "banking",
      labelId: "Perbankan",
      labelEn: "Banking",
      previewKey: "casa",
      rows: [
        {
          key: "nii",
          labelId: "Pendapatan Bunga Bersih (NII)",
          labelEn: "Net Interest Income (NII)",
          value: niiDisplay,
          valueType: "currency",
          currency: flowEffectiveCurrency,
          formula: "Pendapatan bunga − Beban bunga",
        },
        {
          key: "total_loans",
          labelId: "Total Kredit / Pembiayaan",
          labelEn: "Total Loans & Financing",
          value: loansDisplay,
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Kredit pihak ketiga + pihak berelasi",
        },
        {
          key: "total_deposits",
          labelId: "Total DPK",
          labelEn: "Total Deposits (DPK)",
          value: dpkDisplay,
          valueType: "currency",
          currency: bsEffectiveCurrency,
          formula: "Giro + Tabungan + Deposito (termasuk dana syariah)",
        },
        {
          key: "casa",
          labelId: "CASA Ratio",
          labelEn: "CASA Ratio",
          value:
            hasGiroAndSaving && dpkRaw !== null
              ? safePositiveDiv(giroRaw + savingRaw, dpkRaw, 100)
              : null,
          valueType: "percent",
          currency: bsEffectiveCurrency,
          formula:
            "(Giro + Tabungan) / DPK × 100% (— bila pos giro tidak terpisah di laporan)",
        },
        {
          key: "ldr",
          labelId: "LDR (Loan to Deposit Ratio)",
          labelEn: "LDR (Loan to Deposit Ratio)",
          value: safePositiveDiv(loansRaw, dpkRaw, 100),
          valueType: "percent",
          currency: bsEffectiveCurrency,
          formula: "Total Kredit / Total DPK × 100%",
        },
      ],
    });
  }

  return groups;
}
