import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "idx-fin-test-"));

execFileSync(
  process.execPath,
  [
    path.join(WEB_DIR, "node_modules", "typescript", "bin", "tsc"),
    "--module",
    "CommonJS",
    "--moduleResolution",
    "Node",
    "--target",
    "ES2020",
    "--esModuleInterop",
    "--skipLibCheck",
    "--outDir",
    outDir,
    path.join(
      WEB_DIR,
      "src",
      "modules",
      "financials",
      "components",
      "buildStatementTree.ts",
    ),
    path.join(
      WEB_DIR,
      "src",
      "modules",
      "financials",
      "components",
      "formatters.ts",
    ),
  ],
  { cwd: WEB_DIR, stdio: "inherit" },
);

const require = createRequire(import.meta.url);
const { buildStatementTree } = require(
  path.join(
    outDir,
    "modules",
    "financials",
    "components",
    "buildStatementTree.js",
  ),
);
const { isCreditDisplayItem, normalizeDisplaySign } = require(
  path.join(outDir, "modules", "financials", "components", "formatters.js"),
);

process.on("exit", () => {
  fs.rmSync(outDir, { recursive: true, force: true });
});

function makeItem(id, statementType, rawKey, amount, extra = {}) {
  return {
    id,
    statementType,
    sectionCode: null,
    accountCode: extra.accountCode ?? null,
    rawKey,
    labelId: extra.labelId ?? rawKey,
    labelEn: extra.labelEn ?? rawKey,
    valueType: extra.valueType ?? "currency",
    amount,
    rawAmount: amount,
    amountIdr: amount,
    periodBasis: statementType === "balance_sheet" ? "instant" : "ytd",
    isTotal: Boolean(extra.isTotal),
    isMapped: Boolean(extra.accountCode),
    parentCode: null,
  };
}

test("B3: unwraps OCI BeforeTax children into AfterTax (AADI/BUMI pattern)", () => {
  const items = [
    makeItem(1, "income_statement", "ProfitLoss", 100, {
      accountCode: "is.net_income_total",
    }),
    makeItem(2, "income_statement", "ExchangeDifferencesOnTranslation", -10),
    makeItem(3, "income_statement", "CashFlowHedges", 5),
    makeItem(4, "income_statement", "OtherComprehensiveIncomeBeforeTax", -5),
    makeItem(5, "income_statement", "OtherComprehensiveIncomeAfterTax", -5),
    makeItem(6, "income_statement", "ComprehensiveIncome", 95),
  ];

  const tree = buildStatementTree("income_statement", items);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].item.rawKey, "ComprehensiveIncome");
  const ociAfter = tree[0].children.find(
    (c) => c.item.rawKey === "OtherComprehensiveIncomeAfterTax",
  );
  assert.ok(ociAfter, "OCI AfterTax node must exist");
  assert.equal(ociAfter.children.length, 2);
  assert.deepEqual(
    ociAfter.children.map((c) => c.item.rawKey),
    ["ExchangeDifferencesOnTranslation", "CashFlowHedges"],
  );
});

test("B5 + M1: keeps ContinuingOps subtotal only when DiscontinuedOps is non-zero", () => {
  const withDisc = [
    makeItem(1, "income_statement", "ProfitLossBeforeIncomeTax", 150, {
      accountCode: "is.profit_before_tax",
    }),
    makeItem(2, "income_statement", "TaxBenefitExpenses", -25),
    makeItem(
      3,
      "income_statement",
      "Total profit (loss) from continuing operations",
      125,
    ),
    makeItem(
      4,
      "income_statement",
      "Profit (loss) from discontinued operations",
      75,
    ),
    makeItem(5, "income_statement", "Total profit (loss)", 200, {
      accountCode: "is.net_income_total",
    }),
  ];
  const treeDisc = buildStatementTree("income_statement", withDisc);
  assert.equal(treeDisc[0].item.rawKey, "Total profit (loss)");
  assert.deepEqual(
    treeDisc[0].children.map((c) => c.item.rawKey),
    [
      "Total profit (loss) from continuing operations",
      "Profit (loss) from discontinued operations",
    ],
  );

  const withoutDisc = withDisc.map((it) =>
    it.id === 4 ? { ...it, amount: 0, rawAmount: 0 } : it,
  );
  const treeNoDisc = buildStatementTree("income_statement", withoutDisc);
  assert.ok(
    !treeNoDisc[0].children.some((c) =>
      c.item.rawKey.includes("continuing operations"),
    ),
  );
});

test("B6: equity_change dividends shown as negative and note depreciation not inverted", () => {
  const eqDiv = makeItem(
    1,
    "equity_change",
    "DistributionsOfCashDividends",
    500,
  );
  assert.equal(isCreditDisplayItem(eqDiv), true);
  assert.equal(normalizeDisplaySign(500, eqDiv), -500);

  const noteDepr = makeItem(2, "note", "Depreciation", 120, {
    accountCode: "is.depreciation",
  });
  assert.equal(isCreditDisplayItem(noteDepr), false);
  assert.equal(normalizeDisplaySign(120, noteDepr), 120);

  const isDepr = makeItem(3, "income_statement", "Depreciation", 120, {
    accountCode: "is.depreciation",
  });
  assert.equal(isCreditDisplayItem(isDepr), true);
  assert.equal(normalizeDisplaySign(120, isDepr), -120);
});
