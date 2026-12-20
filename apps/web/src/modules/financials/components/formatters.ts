import { formatLocales, type Locale } from "../../../lib/locales";
import type { FinancialStatementItem } from "../types";

const CREDIT_ACCOUNT_CODES = new Set([
  "is.cost_of_revenue",
  "bk.interest_expense",
  "ins.service_expense",
  "is.depreciation",
  "cf.capex_ppe",
  "bk.loans_allowance",
]);

const IS_CREDIT_RE =
  /^(CostOf|SellingExpenses|GeneralAndAdministrativeExpenses|AdministrativeExpenses|InterestAndFinanceCosts|FinanceCosts|InterestExpenses?|ShariaExpenses?|FinalTaxExpenses?|OtherExpenses|OtherInsuranceExpenses|OtherOperatingExpenses|OtherFeesAndCommissionsExpenses|NonOperatingExpenses|OperatingExpenses|InsuranceServiceExpenses?|ClaimExpenses|PersonnelExpenses|InterconnectionExpenses|TicketingSalesAndPromotionExpenses|NetworkOperationExpenses|MaintenanceAndOverhaulExpenses|RentMaintenanceAndImprovementExpenses|EmployeeBenefitsExpenses|AllowancesForImpairmentLosses|AdditionReversalOfImpairmentLoss|LossOn|Depreciation(Expenses?|AndAmortisation)|AmortisationExpenses?|ImpairmentLoss|TaxOnOtherComprehensiveIncome|ReclassificationAdjustmentsOn)/i;

const CF_OUTFLOW_RE =
  /^(Payments?(To|For|Of)|OtherCashPayments|PlacementOf|CashAdvancesAndLoansMade|Interests?Paid|Dividends?Paid|CashOutflows?|AcquisitionOf)/i;

const BS_CONTRA_RE =
  /^(AccumulatedDepreciation|AccumulatedAmortisation|AllowanceForImpairment|TreasuryStocks?|TreasuryShares?)/i;

const EQ_DEDUCTION_RE =
  /^(DistributionsOfCashDividends|DistributionsOfStockDividends|StockIssuanceCosts)$/i;

export function isCreditDisplayItem(
  item: Pick<
    FinancialStatementItem,
    "statementType" | "accountCode" | "rawKey"
  >,
): boolean {
  if (
    item.statementType !== "note" &&
    item.accountCode &&
    CREDIT_ACCOUNT_CODES.has(item.accountCode)
  ) {
    return true;
  }
  const key = (item.rawKey || "").replace(/[\s,()_-]+/g, "");
  if (item.statementType === "income_statement") return IS_CREDIT_RE.test(key);
  if (item.statementType === "cash_flow") return CF_OUTFLOW_RE.test(key);
  if (item.statementType === "balance_sheet") return BS_CONTRA_RE.test(key);
  if (item.statementType === "equity_change") return EQ_DEDUCTION_RE.test(key);
  return false;
}

export function normalizeDisplaySign(
  value: number | null | undefined,
  item?: Pick<
    FinancialStatementItem,
    "statementType" | "accountCode" | "rawKey"
  >,
): number | null | undefined {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return value;
  }
  if (value !== 0 && item && isCreditDisplayItem(item)) {
    return -value;
  }
  return value;
}

function wrapNegative(formatted: string, isNegative: boolean): string {
  return isNegative ? `(${formatted})` : formatted;
}

export function formatMoneyCompact(
  value: number | null | undefined,
  currency: string,
  locale: Locale,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const isNeg = value < 0;
  const abs = Math.abs(value);
  const nf = new Intl.NumberFormat(formatLocales[locale], {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  let text: string;
  if (currency === "IDR") {
    if (abs >= 1e12) text = `Rp${nf.format(abs / 1e12)} T`;
    else if (abs >= 1e9) text = `Rp${nf.format(abs / 1e9)} M`;
    else if (abs >= 1e6) text = `Rp${nf.format(abs / 1e6)} jt`;
    else
      text = `Rp${new Intl.NumberFormat(formatLocales[locale], { maximumFractionDigits: 0 }).format(abs)}`;
  } else {
    const prefix = currency === "USD" ? "$" : `${currency} `;
    if (abs >= 1e9) text = `${prefix}${nf.format(abs / 1e9)} B`;
    else if (abs >= 1e6) text = `${prefix}${nf.format(abs / 1e6)} M`;
    else if (abs >= 1e3) text = `${prefix}${nf.format(abs / 1e3)} K`;
    else text = `${prefix}${nf.format(abs)}`;
  }

  return wrapNegative(text, isNeg);
}

export function formatMoneyExact(
  value: number | null | undefined,
  currency: string,
  locale: Locale,
  valueType = "currency",
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const isNeg = value < 0;
  const abs = Math.abs(value);

  if (valueType === "percent") {
    const text = `${new Intl.NumberFormat(formatLocales[locale], {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(abs)}%`;
    return wrapNegative(text, isNeg);
  }
  if (valueType === "ratio") {
    const text = `${new Intl.NumberFormat(formatLocales[locale], {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(abs)}x`;
    return wrapNegative(text, isNeg);
  }
  if (valueType === "per_share") {
    const prefix =
      currency === "IDR" ? "Rp" : currency === "USD" ? "$" : `${currency} `;
    const text = `${prefix}${new Intl.NumberFormat(formatLocales[locale], {
      minimumFractionDigits: currency === "IDR" ? 2 : 4,
      maximumFractionDigits: currency === "IDR" ? 2 : 5,
    }).format(abs)}`;
    return wrapNegative(text, isNeg);
  }
  const num = new Intl.NumberFormat(formatLocales[locale], {
    maximumFractionDigits: 0,
  }).format(abs);
  const text =
    currency === "IDR"
      ? `Rp${num}`
      : currency === "USD"
        ? `$${num}`
        : `${currency} ${num}`;
  return wrapNegative(text, isNeg);
}

export function formatPct(
  value: number | null | undefined,
  locale: Locale,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const text = `${new Intl.NumberFormat(formatLocales[locale], {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value))}%`;
  return wrapNegative(text, value < 0);
}

export function formatRatio(
  value: number | null | undefined,
  locale: Locale,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const text = `${new Intl.NumberFormat(formatLocales[locale], {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value))}x`;
  return wrapNegative(text, value < 0);
}
