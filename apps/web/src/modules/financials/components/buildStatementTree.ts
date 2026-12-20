import type { FinancialStatementItem, StatementType } from "../types";

export interface StatementTreeNode {
  id: string;
  item: FinancialStatementItem;
  children: StatementTreeNode[];
  isSynthetic?: boolean;
}

function compactKey(it: FinancialStatementItem): string {
  return (it.rawKey || "").replace(/[\s,()_-]+/g, "");
}

function isBsCurrentAssets(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.current_assets" ||
    /^(Total)?CurrentAssets$/i.test(compactKey(it)) ||
    /^total current assets$/i.test(it.labelEn) ||
    /^jumlah aset lancar$/i.test(it.labelId)
  );
}

function isBsNonCurrentAssets(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.non_current_assets" ||
    /^(Total)?NonCurrentAssets$/i.test(compactKey(it)) ||
    /^total non-current assets$/i.test(it.labelEn) ||
    /^jumlah aset tidak lancar$/i.test(it.labelId)
  );
}

function isBsTotalAssets(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.total_assets" ||
    /^(Total)?Assets$/i.test(compactKey(it)) ||
    /^total assets$/i.test(it.labelEn)
  );
}

function isBsCurrentLiab(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.current_liabilities" ||
    /^(Total)?CurrentLiabilities$/i.test(compactKey(it)) ||
    /^total current liabilities$/i.test(it.labelEn) ||
    /^jumlah liabilitas jangka pendek$/i.test(it.labelId)
  );
}

function isBsNonCurrentLiab(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.non_current_liabilities" ||
    /^(Total)?NonCurrentLiabilities$/i.test(compactKey(it)) ||
    /^total non-current liabilities$/i.test(it.labelEn) ||
    /^jumlah liabilitas jangka panjang$/i.test(it.labelId)
  );
}

function isBsTotalLiab(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.total_liabilities" ||
    /^(Total)?Liabilities$/i.test(compactKey(it)) ||
    /^total liabilities$/i.test(it.labelEn)
  );
}

function isBsTempSyirkah(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bk.temp_syirkah_funds" ||
    /^(Total)?TemporarySyirkahFunds$/i.test(compactKey(it)) ||
    /total temporary syirkah funds/i.test(it.labelEn)
  );
}

function isBsEquityParent(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.total_equity_parent" ||
    /^(Total)?EquityParent$/i.test(compactKey(it)) ||
    /^(Total)?EquityAttributableToEquityOwnersOfParentEntity$/i.test(
      compactKey(it),
    ) ||
    /^total equity attributable to equity owners of parent entity$/i.test(
      it.labelEn,
    )
  );
}

function isBsTotalEquity(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bs.total_equity" ||
    /^(Total)?Equity$/i.test(compactKey(it)) ||
    /^total equity$/i.test(it.labelEn)
  );
}

function isBsGrandTotal(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "bk.liab_temp_equity_total" ||
    /liabilitiesandequity$/i.test(compactKey(it)) ||
    /liabilitiestemporarysyirkahfundsandequity$/i.test(compactKey(it)) ||
    /total liabilities.*and equity$/i.test(it.labelEn)
  );
}

function buildBalanceSheetTree(
  items: FinancialStatementItem[],
): StatementTreeNode[] {
  const hasClassified =
    items.some(isBsCurrentAssets) && items.some(isBsTotalAssets);

  if (hasClassified) {
    const roots: StatementTreeNode[] = [];
    let bucket: FinancialStatementItem[] = [];
    let assetSubtotals: StatementTreeNode[] = [];
    let liabSubtotals: StatementTreeNode[] = [];
    let seenTotalAssets = false;
    let seenTotalLiab = false;

    const toNodes = (arr: FinancialStatementItem[]): StatementTreeNode[] =>
      arr.map((item) => ({ id: `item-${item.id}`, item, children: [] }));

    for (const it of items) {
      if (isBsGrandTotal(it)) {
        roots.push({
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        });
        bucket = [];
        continue;
      }

      if (!seenTotalAssets && isBsCurrentAssets(it)) {
        assetSubtotals.push({
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        });
        bucket = [];
        continue;
      }
      if (!seenTotalAssets && isBsNonCurrentAssets(it)) {
        assetSubtotals.push({
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        });
        bucket = [];
        continue;
      }
      if (!seenTotalAssets && isBsTotalAssets(it)) {
        roots.push({
          id: `item-${it.id}`,
          item: it,
          children: [...assetSubtotals, ...toNodes(bucket)],
        });
        assetSubtotals = [];
        bucket = [];
        seenTotalAssets = true;
        continue;
      }

      if (seenTotalAssets && !seenTotalLiab && isBsCurrentLiab(it)) {
        liabSubtotals.push({
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        });
        bucket = [];
        continue;
      }
      if (seenTotalAssets && !seenTotalLiab && isBsNonCurrentLiab(it)) {
        liabSubtotals.push({
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        });
        bucket = [];
        continue;
      }
      if (seenTotalAssets && !seenTotalLiab && isBsTotalLiab(it)) {
        roots.push({
          id: `item-${it.id}`,
          item: it,
          children: [...liabSubtotals, ...toNodes(bucket)],
        });
        liabSubtotals = [];
        bucket = [];
        seenTotalLiab = true;
        continue;
      }

      if (seenTotalLiab && isBsEquityParent(it)) {
        const parentNode: StatementTreeNode = {
          id: `item-${it.id}`,
          item: it,
          children: toNodes(bucket),
        };
        assetSubtotals = [];
        liabSubtotals = [parentNode];
        bucket = [];
        continue;
      }

      if (seenTotalLiab && isBsTotalEquity(it)) {
        roots.push({
          id: `item-${it.id}`,
          item: it,
          children: [...liabSubtotals, ...toNodes(bucket)],
        });
        liabSubtotals = [];
        bucket = [];
        continue;
      }

      bucket.push(it);
    }

    if (assetSubtotals.length > 0) roots.push(...assetSubtotals);
    if (liabSubtotals.length > 0) roots.push(...liabSubtotals);
    if (bucket.length > 0) roots.push(...toNodes(bucket));
    return roots;
  }

  // Liquidity / Banking Balance Sheet (BBCA, BBNI, BBRI, BMRI, BBTN)
  const roots: StatementTreeNode[] = [];
  let bucket: FinancialStatementItem[] = [];
  let equityParentNodes: StatementTreeNode[] = [];
  const toNodes = (arr: FinancialStatementItem[]): StatementTreeNode[] =>
    arr.map((item) => ({ id: `item-${item.id}`, item, children: [] }));

  for (const it of items) {
    if (isBsEquityParent(it)) {
      equityParentNodes.push({
        id: `item-${it.id}`,
        item: it,
        children: toNodes(bucket),
      });
      bucket = [];
      continue;
    }
    if (isBsTotalEquity(it)) {
      roots.push({
        id: `item-${it.id}`,
        item: it,
        children: [...equityParentNodes, ...toNodes(bucket)],
      });
      equityParentNodes = [];
      bucket = [];
      continue;
    }
    if (
      isBsTotalAssets(it) ||
      isBsTotalLiab(it) ||
      isBsTempSyirkah(it) ||
      isBsGrandTotal(it)
    ) {
      roots.push({ id: `item-${it.id}`, item: it, children: toNodes(bucket) });
      bucket = [];
      continue;
    }
    bucket.push(it);
  }
  if (equityParentNodes.length > 0) roots.push(...equityParentNodes);
  if (bucket.length > 0) roots.push(...toNodes(bucket));
  return roots;
}

function isIsGrossProfit(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "is.gross_profit" ||
    /^GrossProfit$/i.test(it.rawKey) ||
    /^total gross profit$/i.test(it.labelEn)
  );
}

function isIsOperatingIncome(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "is.operating_income" ||
    /^(Total)?(Income|Profit)FromOperations?$/i.test(compactKey(it)) ||
    /^total profit from operation$/i.test(it.labelEn)
  );
}

function isIsProfitBeforeTax(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "is.profit_before_tax" ||
    /^ProfitLossBeforeIncomeTax$/i.test(it.rawKey) ||
    /^total profit \(loss\) before tax$/i.test(it.labelEn)
  );
}

function isIsContinuingOps(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?ProfitLossFromContinuingOperations$/i.test(compactKey(it)) ||
    /^total profit \(loss\) from continuing operations$/i.test(it.labelEn)
  );
}

function isIsDiscontinuedOps(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?ProfitLossFromDiscontinuedOperations$/i.test(compactKey(it)) ||
    /^profit \(loss\) from discontinued operations$/i.test(it.labelEn)
  );
}

function isIsProfitLoss(it: FinancialStatementItem): boolean {
  return (
    it.accountCode === "is.net_income_total" ||
    /^(Total)?ProfitLoss$/i.test(compactKey(it)) ||
    /^total profit \(loss\)$/i.test(it.labelEn)
  );
}

function isOciNotReclassTotal(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?OtherComprehensiveIncomeThatWillNotBeReclassifiedToProfitOrLoss(Before|After)Tax$/i.test(
      compactKey(it),
    ) ||
    /^total other comprehensive income that will not be reclassified to profit or loss/i.test(
      it.labelEn,
    )
  );
}

function isOciReclassTotal(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?OtherComprehensiveIncomeThatMayBeReclassifiedToProfitOrLoss(Before|After)Tax$/i.test(
      compactKey(it),
    ) ||
    /^total other comprehensive income that may be reclassified to profit or loss/i.test(
      it.labelEn,
    )
  );
}

function isOciTotal(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?OtherComprehensiveIncome(Before|After)Tax$/i.test(
      compactKey(it),
    ) ||
    /^total other comprehensive income, (before|after) tax$/i.test(it.labelEn)
  );
}

function isIsComprehensiveIncome(it: FinancialStatementItem): boolean {
  return (
    /^(Total)?ComprehensiveIncome$/i.test(compactKey(it)) ||
    /^total comprehensive income$/i.test(it.labelEn)
  );
}

function buildIncomeStatementTree(
  items: FinancialStatementItem[],
): StatementTreeNode[] {
  const toNode = (item: FinancialStatementItem): StatementTreeNode => ({
    id: `item-${item.id}`,
    item,
    children: [],
  });

  const hasNonZeroDiscontinued = items.some(
    (it) => isIsDiscontinuedOps(it) && it.amount !== null && it.amount !== 0,
  );

  // Main profit/loss cascade: Gross Profit -> Operating Income -> PBT -> Profit/Loss
  const mainNodes: StatementTreeNode[] = [];
  let bucket: StatementTreeNode[] = [];
  let ociSubtotals: StatementTreeNode[] = [];
  let ociBucket: StatementTreeNode[] = [];
  let inOci = false;
  let seenComprehensive = false;
  const trailingNodes: StatementTreeNode[] = [];

  for (const it of items) {
    if (seenComprehensive) {
      trailingNodes.push(toNode(it));
      continue;
    }

    if (!inOci) {
      if (
        isIsGrossProfit(it) ||
        isIsOperatingIncome(it) ||
        isIsProfitBeforeTax(it)
      ) {
        const node: StatementTreeNode = {
          id: `item-${it.id}`,
          item: it,
          children: bucket,
        };
        // Nest previous subtotal inside the new cumulative subtotal so every
        // parent's children literally add up to the parent's amount.
        bucket = [node];
        continue;
      }

      if (isIsContinuingOps(it)) {
        if (hasNonZeroDiscontinued) {
          const node: StatementTreeNode = {
            id: `item-${it.id}`,
            item: it,
            children: bucket,
          };
          bucket = [node];
        }
        continue;
      }

      if (isIsProfitLoss(it)) {
        const node: StatementTreeNode = {
          id: `item-${it.id}`,
          item: it,
          children: bucket,
        };
        mainNodes.push(node);
        bucket = [];
        inOci = true;
        continue;
      }

      bucket.push(toNode(it));
      continue;
    }

    // Inside Other Comprehensive Income section before ComprehensiveIncome
    if (isOciNotReclassTotal(it) || isOciReclassTotal(it)) {
      ociSubtotals.push({
        id: `item-${it.id}`,
        item: it,
        children: ociBucket,
      });
      ociBucket = [];
      continue;
    }

    if (isOciTotal(it)) {
      // Combine nested OCI subtotals (and any direct OCI items).
      // When BeforeTax immediately precedes AfterTax with no new items in between,
      // unwrap BeforeTax's children so AfterTax retains all detail rows.
      const prevOci =
        ociSubtotals.length > 0 && ociBucket.length === 0
          ? ociSubtotals.flatMap((n) => (isOciTotal(n.item) ? n.children : [n]))
          : ociSubtotals;
      const children = [...prevOci, ...ociBucket];
      ociSubtotals = [
        {
          id: `item-${it.id}`,
          item: it,
          children,
        },
      ];
      ociBucket = [];
      continue;
    }

    if (isIsComprehensiveIncome(it)) {
      const node: StatementTreeNode = {
        id: `item-${it.id}`,
        item: it,
        children: [...mainNodes, ...ociSubtotals, ...ociBucket],
      };
      mainNodes.length = 0;
      mainNodes.push(node);
      ociSubtotals = [];
      ociBucket = [];
      seenComprehensive = true;
      continue;
    }

    ociBucket.push(toNode(it));
  }

  // Fallback for banks/insurers that don't have ComprehensiveIncome anchor
  const roots: StatementTreeNode[] = [
    ...mainNodes,
    ...bucket,
    ...ociSubtotals,
    ...ociBucket,
  ];
  if (trailingNodes.length > 0) {
    roots.push(...trailingNodes);
  }
  return roots;
}

function isCfOperatingGenerated(it: FinancialStatementItem): boolean {
  return (
    /^CashGeneratedFrom(UsedIn)?Operations$/i.test(compactKey(it)) ||
    /^cash generated from \(used in\) operations$/i.test(it.labelEn)
  );
}

function isCfOperatingBeforeWorkingCap(it: FinancialStatementItem): boolean {
  return (
    /^NetCashFlowsReceivedFromUsedInOperatingActivitiesBeforeChangesInAssetsAndLiabilities$/i.test(
      compactKey(it),
    ) || /before changes in assets and liabilities$/i.test(it.labelEn)
  );
}

function isSubtotalAnchor(
  statementType: StatementType,
  it: FinancialStatementItem,
): boolean {
  if (statementType === "cash_flow") {
    return (
      it.accountCode === "cf.operating" ||
      /NetCashFlowsReceivedFromUsedIn(Operating|Investing|Financing)Activities/i.test(
        compactKey(it),
      ) ||
      /total net cash flows received from \(used in\) (operating|investing|financing) activities/i.test(
        it.labelEn,
      ) ||
      /net increase \(decrease\) in cash/i.test(it.labelEn) ||
      /^NetIncreaseDecreaseInCashAndCashEquivalents$/i.test(compactKey(it))
    );
  }

  return it.isTotal;
}

function buildSequentialSubtotalTree(
  statementType: StatementType,
  items: FinancialStatementItem[],
): StatementTreeNode[] {
  const roots: StatementTreeNode[] = [];
  let bucket: StatementTreeNode[] = [];
  const toNode = (item: FinancialStatementItem): StatementTreeNode => ({
    id: `item-${item.id}`,
    item,
    children: [],
  });

  for (const it of items) {
    if (statementType === "cash_flow" && isCfOperatingBeforeWorkingCap(it)) {
      continue;
    }

    if (statementType === "cash_flow" && isCfOperatingGenerated(it)) {
      bucket = [
        {
          id: `item-${it.id}`,
          item: it,
          children: bucket,
        },
      ];
      continue;
    }

    if (isSubtotalAnchor(statementType, it)) {
      roots.push({
        id: `item-${it.id}`,
        item: it,
        children: bucket,
      });
      bucket = [];
      continue;
    }
    bucket.push(toNode(it));
  }

  if (bucket.length > 0) {
    roots.push(...bucket);
  }

  return roots;
}

export function buildStatementTree(
  statementType: StatementType,
  items: FinancialStatementItem[],
): StatementTreeNode[] {
  if (items.length === 0) return [];
  if (statementType === "balance_sheet") {
    return buildBalanceSheetTree(items);
  }
  if (statementType === "income_statement") {
    return buildIncomeStatementTree(items);
  }
  return buildSequentialSubtotalTree(statementType, items);
}
