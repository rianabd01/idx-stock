export type StatementType =
  | "balance_sheet"
  | "income_statement"
  | "cash_flow"
  | "equity_change"
  | "note";

export interface FinancialHighlights {
  revenue: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
  netIncomeTotal: number | null;
  netIncomeParent: number | null;
  totalAssets: number | null;
  totalLiabilities: number | null;
  totalEquityParent: number | null;
  cashAndEquivalents: number | null;
  totalDebt: number | null;
  operatingCashFlow: number | null;
  capex: number | null;
  freeCashFlow: number | null;
  epsBasic: number | null;
  netInterestIncome: number | null;
  totalLoans: number | null;
  totalDeposits: number | null;
  nplGrossPct?: number | null;
  casaPct: number | null;
  insuranceServiceRev?: number | null;
  netAssetValue?: number | null;
  unitsOutstanding?: number | null;
  navPerUnit?: number | null;
  revenueIdr: number | null;
  netIncomeParentIdr: number | null;
  totalAssetsIdr: number | null;
  totalEquityParentIdr: number | null;
  npmPct: number | null;
  roaPct: number | null;
  roePct: number | null;
  der: number | null;
  currentRatio: number | null;
}

export interface FinancialReportSummary {
  reportId: number;
  ticker: string;
  companyName: string;
  sector: string | null;
  subsector: string | null;
  fiscalYear: number;
  fiscalPeriod: string;
  periodLabel: string;
  periodStart: string | null;
  periodEnd: string;
  periodMonths: number;
  auditStatus: string;
  entityScope: string;
  taxonomyType: string;
  isSharia: boolean;
  accountingStandard: string;
  bsFormat: string | null;
  isFormat: string | null;
  cfFormat: string | null;
  revisionNo: number;
  isRestated: boolean;
  currency: string;
  unitScale: number;
  sourceType: string;
  itemsCount?: number;
  fxClosingRateUsed: number | null;
  fxAverageRateUsed: number | null;
  fxAvgIsEstimate: boolean;
  presentationRounding: string | null;
  warnings: string[];
}

export interface FinancialSummaryRow extends FinancialReportSummary {
  highlights: FinancialHighlights;
}

export interface FinancialStatementItem {
  id: number;
  statementType: StatementType;
  sectionCode: string | null;
  accountCode: string | null;
  rawKey: string;
  labelId: string;
  labelEn: string;
  valueType: string;
  amount: number | null;
  rawAmount: number | null;
  amountIdr: number | null;
  periodBasis: "instant" | "ytd" | "quarter";
  isTotal: boolean;
  isMapped: boolean;
  parentCode: string | null;
}

export interface IssuerListItem {
  ticker: string;
  companyName: string;
  sector: string | null;
  subsector: string | null;
  hasFinancials: boolean;
  latestPeriod: string | null;
  currency: string | null;
  taxonomyType: string | null;
  sourceType: string | null;
}

export interface IssuersListResponse {
  ok: boolean;
  total: number;
  sectors: string[];
  items: IssuerListItem[];
}

export interface FinancialHighlightsResponse {
  ok: boolean;
  total: number;
  periods: string[];
  taxonomies: string[];
  items: FinancialSummaryRow[];
}

export interface FinancialDetailResponse {
  ok: boolean;
  report: FinancialReportSummary;
  highlights: FinancialHighlights;
  stats: {
    totalItems: number;
    mappedItems: number;
    unmappedItems: number;
  };
  availablePeriods: string[];
  statements: Record<StatementType, FinancialStatementItem[]>;
}
