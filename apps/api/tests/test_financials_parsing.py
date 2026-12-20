"""Permanent unit tests for financial statement parsing, repository queries,
FX windowing, and QueuePool transaction handling (zero third-party test deps).

Run from apps/api:
    python -m unittest tests/test_financials_parsing.py
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

API_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = API_DIR.parent.parent
FS_DIR = REPO_ROOT / "fs_feature"
for p in (str(API_DIR), str(FS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.core import db as core_db  # noqa: E402
from app.core.financials_metrics import infer_value_type  # noqa: E402
from app.repositories.financials_repository import (  # noqa: E402
    get_financial_report_detail,
    list_financial_highlights,
    list_issuers,
)
import parse_idx_xbrl as px  # noqa: E402
import sync_fx_and_backfill as fx_sync  # noqa: E402


class _FakeCursor:
    def __init__(self, responses: list, recorded: list[tuple[str, object]]):
        self._responses = responses
        self._recorded = recorded
        self._current = None

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, sql: str, params=None):
        self._recorded.append((sql, params))
        self._current = self._responses.pop(0) if self._responses else []

    def fetchone(self):
        if isinstance(self._current, list):
            return self._current[0] if self._current else None
        return self._current

    def fetchall(self):
        return self._current if isinstance(self._current, list) else []


class _FakeConn:
    def __init__(self, responses: list):
        self._responses = list(responses)
        self.queries: list[tuple[str, object]] = []

    def cursor(self):
        return _FakeCursor(self._responses, self.queries)


class _StubRawConn:
    def __init__(self, closed: bool = False, broken: bool = False):
        self.closed = closed
        self.broken = broken


class _StubFairy:
    def __init__(self, raw: _StubRawConn):
        self.driver_connection = raw
        self.committed = False
        self.rolled_back = False
        self.invalidated = False
        self.closed = False

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def invalidate(self):
        self.invalidated = True

    def close(self):
        self.closed = True


class FinancialsParsingTests(unittest.TestCase):
    def test_infer_value_type_rules_and_no_false_positives(self):
        self.assertEqual(infer_value_type("per_share", "Anything", "income_statement"), "per_share")
        self.assertEqual(
            infer_value_type(None, "DilutedEarningsLossPerShareFromContinuingOperations", "income_statement"),
            "per_share",
        )
        self.assertEqual(
            infer_value_type(None, "Basic earnings (loss) per share from discontinued operations", "income_statement"),
            "per_share",
        )
        self.assertEqual(infer_value_type(None, "SomeTag", "income_statement", "IDRPerShares"), "per_share")
        self.assertEqual(infer_value_type(None, "NonPerformingFinancingGross", "note", "IDR"), "percent")
        self.assertEqual(infer_value_type(None, "CapitalAdequacyRatio", "note"), "percent")
        self.assertEqual(infer_value_type(None, "BOPO", "note"), "percent")
        # Monetary tags containing 'car'/'nim' substrings MUST remain currency
        self.assertEqual(
            infer_value_type(None, "CarryingAmountOfNonFinancialAssetLiability", "income_statement"),
            "currency",
        )
        self.assertEqual(
            infer_value_type(None, "CarryingAmountOfNonFinancialAssetLiability", "note"),
            "currency",
        )
        # Outside note, percent regex does not fire
        self.assertEqual(infer_value_type(None, "NonPerformingFinancingGross", "balance_sheet"), "currency")

    def test_rescale_per_share_post_pass(self):
        accounts = {"is.eps_basic": {"value_type": "per_share"}}

        # AKRA (Ribuan) -> rescaled x1000
        warnings: list[str] = []
        items_akra = [
            {"statement_type": "income_statement", "account_code": "is.net_income_parent", "raw_key": "ProfitLossAttributableToParentEntity", "raw_amount": Decimal("660000000000"), "amount": Decimal("660000000000"), "extra": {}},
            {"statement_type": "income_statement", "account_code": "is.eps_basic", "raw_key": "BasicEarningsLossPerShareFromContinuingOperations", "raw_amount": Decimal("0.03325"), "amount": Decimal("0.03325"), "extra": {}},
        ]
        px.rescale_per_share_items(items_akra, 1000, accounts, warnings)
        self.assertEqual(items_akra[1]["amount"], Decimal("33.25000"))
        self.assertEqual(len(warnings), 1)

        # TLKM (XLSX Miliaran) -> rescaled x1e9 via compact_key match
        warnings_tlkm: list[str] = []
        items_tlkm = [
            {"statement_type": "income_statement", "account_code": None, "raw_key": "Total profit (loss) from continuing operations", "raw_amount": Decimal("6054"), "amount": Decimal("6054000000000"), "extra": {}},
            {"statement_type": "income_statement", "account_code": "is.eps_basic", "raw_key": "Basic earnings (loss) per share from continuing operations", "raw_amount": Decimal("4.39E-8"), "amount": Decimal("4.39E-8"), "extra": {}},
        ]
        px.rescale_per_share_items(items_tlkm, 1_000_000_000, accounts, warnings_tlkm)
        self.assertEqual(items_tlkm[1]["amount"], Decimal("43.9000000000"))

        # GOTO (~1.19T shares) -> NOT rescaled; zero EPS -> no ZeroDivisionError
        warnings_goto: list[str] = []
        items_goto = [
            {"statement_type": "income_statement", "account_code": "is.net_income_parent", "raw_key": "ProfitLossAttributableToParentEntity", "raw_amount": Decimal("-100000000000"), "amount": Decimal("-100000000000"), "extra": {}},
            {"statement_type": "income_statement", "account_code": "is.eps_basic", "raw_key": "BasicEarningsLossPerShareFromContinuingOperations", "raw_amount": Decimal("-0.084"), "amount": Decimal("-0.084"), "extra": {}},
            {"statement_type": "income_statement", "account_code": None, "raw_key": "BasicEarningsLossPerShareFromDiscontinuedOperations", "raw_amount": Decimal("0"), "amount": Decimal("0"), "extra": {}},
        ]
        px.rescale_per_share_items(items_goto, 1_000_000, accounts, warnings_goto)
        self.assertEqual(items_goto[1]["amount"], Decimal("-0.084"))
        self.assertEqual(items_goto[2]["amount"], Decimal("0"))
        self.assertEqual(warnings_goto, [])

    def test_npf_fraction_conversion_boundary(self):
        def convert(code: str, val: Decimal) -> Decimal:
            if code in px._NPF_FRACTION_ACCOUNTS and Decimal("0") < abs(val) < Decimal("0.25"):
                return val * Decimal("100")
            return val

        self.assertEqual(convert("bk.npl_gross_pct", Decimal("0.0098")), Decimal("0.9800"))
        self.assertEqual(convert("bk.npf_net_pct", Decimal("0.0041")), Decimal("0.4100"))
        self.assertEqual(convert("bk.npl_gross_pct", Decimal("0.25")), Decimal("0.25"))
        self.assertEqual(convert("bk.npl_gross_pct", Decimal("0")), Decimal("0"))
        self.assertEqual(convert("is.revenue", Decimal("0.0098")), Decimal("0.0098"))

    def test_repository_tie_breaker_distinct_and_items_count(self):
        conn = _FakeConn([{"total": 1}, [], []])
        list_issuers(conn)
        self.assertIn(
            "ORDER BY r.fiscal_year DESC, r.period_months DESC, (r.entity_scope <> 'consolidated'), r.id DESC",
            conn.queries[1][0],
        )

        conn_hl = _FakeConn([{"total": 0}, [], [], []])
        list_financial_highlights(conn_hl)
        self.assertIn("r.items_count", conn_hl.queries[1][0])
        self.assertNotIn("SELECT COUNT(*)\n                    FROM financial_statement_items", conn_hl.queries[1][0])

        rep_row = {
            "id": 1, "ticker": "AADI", "company_name": "AADI", "sector": "Energy", "subsector": "Coal",
            "fiscal_year": 2026, "fiscal_period": "Q1", "period_start": date(2026, 1, 1), "period_end": date(2026, 3, 31),
            "period_months": 3, "audit_status": "unaudited", "entity_scope": "consolidated", "taxonomy_type": "general",
            "is_sharia": False, "accounting_standard": "PSAK", "bs_format": "classified", "is_format": "function",
            "cf_format": "direct", "revision_no": 1, "is_restated": False, "currency": "IDR", "unit_scale": 1,
            "source_type": "idx_xbrl", "fx_closing_rate": None, "fx_average_rate": None, "fx_rate_source": None,
            "raw_meta": {},
        }
        conn_det = _FakeConn([
            rep_row,
            {},
            [],
            [{"fiscal_year": 2026, "fiscal_period": "Q1", "period_months": 3}],
        ])
        detail = get_financial_report_detail(conn_det, "AADI")
        self.assertIsNotNone(detail)
        self.assertIn(
            "ORDER BY r.fiscal_year DESC, r.period_months DESC, (r.entity_scope <> 'consolidated'), r.id DESC",
            conn_det.queries[0][0],
        )
        self.assertIn("SELECT DISTINCT fiscal_year, fiscal_period, period_months", conn_det.queries[3][0])

    def test_get_connection_autocommit_rollback_and_invalidate(self):
        # Clean exit -> commit + close
        fairy_ok = _StubFairy(_StubRawConn())
        with patch.object(core_db, "_get_pool") as mock_pool:
            mock_pool.return_value.connect.return_value = fairy_ok
            with core_db.get_connection() as conn:
                self.assertIs(conn, fairy_ok)
        self.assertTrue(fairy_ok.committed)
        self.assertFalse(fairy_ok.rolled_back)
        self.assertTrue(fairy_ok.closed)

        # Normal error on live conn -> rollback + close
        fairy_err = _StubFairy(_StubRawConn())
        with patch.object(core_db, "_get_pool") as mock_pool:
            mock_pool.return_value.connect.return_value = fairy_err
            with self.assertRaises(ValueError):
                with core_db.get_connection():
                    raise ValueError("boom")
        self.assertTrue(fairy_err.rolled_back)
        self.assertFalse(fairy_err.invalidated)
        self.assertTrue(fairy_err.closed)

        # Error on closed/broken conn -> invalidate + close (no rollback crash)
        fairy_broken = _StubFairy(_StubRawConn(broken=True))
        with patch.object(core_db, "_get_pool") as mock_pool:
            mock_pool.return_value.connect.return_value = fairy_broken
            with self.assertRaises(RuntimeError):
                with core_db.get_connection():
                    raise RuntimeError("dropped")
        self.assertTrue(fairy_broken.invalidated)
        self.assertFalse(fairy_broken.rolled_back)
        self.assertTrue(fairy_broken.closed)

    def test_resolve_period_fx_10_day_window_no_fallback(self):
        # Case 1: midpoint from 2025-12-31=16669 and 2026-03-31=16999
        cur_mid = _FakeCursor([(Decimal("16999"),), (2, Decimal("16996")), (Decimal("16669"),)], [])
        c, a, est = fx_sync.resolve_period_fx(cur_mid, "USD", date(2026, 1, 1), date(2026, 3, 31))
        self.assertEqual(c, Decimal("16999"))
        self.assertEqual(a, Decimal("16834"))
        self.assertTrue(est)

        # Case 2: >= 3 daily rates -> real AVG, estimate=False
        cur_real = _FakeCursor([(Decimal("17000"),), (60, Decimal("16850.125"))], [])
        c2, a2, est2 = fx_sync.resolve_period_fx(cur_real, "USD", date(2026, 1, 1), date(2026, 3, 31))
        self.assertEqual(c2, Decimal("17000"))
        self.assertEqual(a2, Decimal("16850.1250"))
        self.assertFalse(est2)

        # Case 3: missing currency/period -> None (strict no-fallback)
        cur_miss = _FakeCursor([None, (0, None)], [])
        c3, a3, est3 = fx_sync.resolve_period_fx(cur_miss, "SGD", date(2026, 1, 1), date(2026, 3, 31))
        self.assertIsNone(c3)
        self.assertIsNone(a3)
        self.assertIsNone(est3)

        # Case 4: period_start is None -> closing only, no crash
        cur_null_start = _FakeCursor([(Decimal("16999"),)], [])
        c4, a4, est4 = fx_sync.resolve_period_fx(cur_null_start, "USD", None, date(2026, 3, 31))
        self.assertEqual(c4, Decimal("16999"))
        self.assertIsNone(a4)
        self.assertIsNone(est4)

    def test_write_batch_file_hash_skip_vs_force_and_per_report_rollback(self):
        class _BatchCursor:
            def __init__(self, conn):
                self.conn = conn
                self._result = None

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def execute(self, sql: str, params=None):
                self.conn.events.append(("exec", " ".join(sql.split()), params))
                self._result = self.conn.on_execute(sql, params)

            def executemany(self, sql: str, seq):
                rows = list(seq)
                self.conn.events.append(("execmany", " ".join(sql.split()), len(rows)))

            def fetchone(self):
                return self._result

        class _BatchConn:
            def __init__(self, handler):
                self.on_execute = handler
                self.events: list[tuple] = []

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def cursor(self):
                return _BatchCursor(self)

            def commit(self):
                self.events.append(("commit",))

            def rollback(self):
                self.events.append(("rollback",))

        def make_parsed(ticker: str, file_hash: str) -> dict:
            item = {
                "statement_type": "income_statement",
                "section_code": "profit",
                "account_code": "is.net_income_parent",
                "raw_key": "ProfitLossAttributableToParentEntity",
                "raw_label": "Laba induk",
                "raw_amount": Decimal("100"),
                "amount": Decimal("100"),
                "period_basis": "ytd",
                "sort_order": 10,
                "is_total": True,
                "extra": {},
            }
            rep = {
                "ticker": ticker,
                "fiscal_year": 2026,
                "fiscal_period": "Q1",
                "period_start": "2026-01-01",
                "period_end": "2026-03-31",
                "period_months": 3,
                "audit_status": "unaudited",
                "entity_scope": "consolidated",
                "taxonomy_type": "general",
                "is_sharia": False,
                "accounting_standard": "PSAK",
                "bs_format": "classified",
                "is_format": "function",
                "cf_format": "direct",
                "revision_no": 1,
                "is_restated": False,
                "is_latest": True,
                "currency": "IDR",
                "functional_currency": "IDR",
                "unit_scale": 1,
                "fx_closing_rate": None,
                "fx_average_rate": None,
                "fx_rate_source": None,
                "source_type": "idx_xbrl",
                "source_url": f"dummy/{ticker}.zip",
                "file_hash": file_hash,
                "filed_at": None,
                "raw_meta": {},
            }
            hl = {
                "ticker": ticker, "fiscal_year": 2026, "fiscal_period": "Q1", "period_months": 3,
                "period_end": "2026-03-31", "taxonomy_type": "general", "currency": "IDR",
                "revenue": None, "gross_profit": None, "operating_income": None,
                "net_income_total": None, "net_income_parent": Decimal("100"), "ebitda": None,
                "total_assets": None, "total_liabilities": None, "total_equity_parent": None,
                "cash_and_equivalents": None, "total_debt": None, "operating_cash_flow": None,
                "capex": None, "free_cash_flow": None, "eps_basic": None,
                "net_interest_income": None, "total_loans": None, "total_deposits": None, "casa_pct": None,
                "revenue_idr": None, "net_income_parent_idr": Decimal("100"),
                "total_assets_idr": None, "total_equity_parent_idr": None,
                "fx_closing_rate_used": Decimal("1"), "fx_average_rate_used": Decimal("1"),
                "npm_pct": None, "roa_pct": None, "roe_pct": None, "der": None, "current_ratio": None,
                "extra_metrics": {"fx_status": "ok", "warnings": []},
            }
            return {
                "company_profile": {"ticker": ticker, "company_name": ticker, "sector": "Tech", "subsector": "Software"},
                "report": rep,
                "items": [item],
                "highlight": hl,
                "unmapped_items_count": 0,
                "checks": [],
                "warnings": [],
            }

        accounts_seed = {
            "accounts": [{
                "code": "is.net_income_parent", "statement_type": "income_statement",
                "taxonomy_type": "general", "accounting_standard": "PSAK",
                "label_id": "Laba induk", "label_en": "Net income parent",
                "value_type": "currency", "is_instant": False, "parent_code": None,
                "normal_sign": 1, "sort_order": 90,
            }]
        }
        aliases_seed = {
            "aliases": [{
                "source_type": "idx_xbrl", "source_key": "ProfitLossAttributableToParentEntity",
                "account_code": "is.net_income_parent", "taxonomy_type": "", "accounting_standard": "",
            }]
        }

        # 1) force=False with matching (file_hash, items_count): dictionary commits first, skips rewrite, logs 'skipped'
        def skip_handler(sql: str, params):
            if "SELECT id, file_hash, items_count" in sql:
                return (42, "hash-same", 1)
            return None

        conn_skip = _BatchConn(skip_handler)
        with patch("psycopg.connect", return_value=conn_skip), patch("os.getenv", return_value="postgresql://stub"):
            ids_skip = px.write_batch_to_db([make_parsed("AAAA", "hash-same")], accounts_seed, aliases_seed, force=False)
        self.assertEqual(ids_skip, [42])
        commit_idx = next(i for i, e in enumerate(conn_skip.events) if e[0] == "commit")
        first_select_idx = next(i for i, e in enumerate(conn_skip.events) if e[0] == "exec" and "SELECT id, file_hash, items_count" in e[1])
        self.assertLess(commit_idx, first_select_idx, "Dictionary must commit before per-report loop")
        self.assertFalse(any(e[0] == "exec" and "DELETE FROM financial_statement_items" in e[1] for e in conn_skip.events))
        self.assertTrue(any(e[0] == "exec" and "INSERT INTO financial_ingest_logs" in e[1] and "'skipped'" in e[1] for e in conn_skip.events))

        # 2) force=True with identical file_hash: rewrites items and logs 'mapped'
        def force_handler(sql: str, params):
            if "RETURNING id, fx_closing_rate, fx_average_rate" in sql:
                return (42, None, None)
            return None

        conn_force = _BatchConn(force_handler)
        with patch("psycopg.connect", return_value=conn_force), patch("os.getenv", return_value="postgresql://stub"):
            ids_force = px.write_batch_to_db([make_parsed("AAAA", "hash-same")], accounts_seed, aliases_seed, force=True)
        self.assertEqual(ids_force, [42])
        self.assertFalse(any(e[0] == "exec" and "SELECT id, file_hash, items_count" in e[1] for e in conn_force.events))
        self.assertTrue(any(e[0] == "exec" and "DELETE FROM financial_statement_items" in e[1] for e in conn_force.events))
        self.assertTrue(any(e[0] == "execmany" and "INSERT INTO financial_statement_items" in e[1] for e in conn_force.events))
        self.assertTrue(any(e[0] == "exec" and "INSERT INTO financial_ingest_logs" in e[1] and "'mapped'" in e[1] for e in conn_force.events))

        # 3) Report #1 fails -> rollback + 'failed' log commit; Report #2 still commits and returns its id
        def partial_fail_handler(sql: str, params):
            if "INSERT INTO company_profiles" in sql and params and params[0] == "BAD1":
                raise RuntimeError("boom on BAD1")
            if "RETURNING id, fx_closing_rate, fx_average_rate" in sql:
                return (99, None, None)
            return None

        conn_fail = _BatchConn(partial_fail_handler)
        with patch("psycopg.connect", return_value=conn_fail), patch("os.getenv", return_value="postgresql://stub"):
            ids_partial = px.write_batch_to_db(
                [make_parsed("BAD1", "h1"), make_parsed("GOOD", "h2")],
                accounts_seed,
                aliases_seed,
                force=True,
            )
        self.assertEqual(ids_partial, [99])
        self.assertTrue(any(e[0] == "rollback" for e in conn_fail.events))
        self.assertTrue(
            any(
                e[0] == "exec"
                and "INSERT INTO financial_ingest_logs" in e[1]
                and "'failed'" in e[1]
                and e[2][0] == "BAD1"
                for e in conn_fail.events
            )
        )
        self.assertTrue(
            any(
                e[0] == "exec"
                and "INSERT INTO financial_ingest_logs" in e[1]
                and "'mapped'" in e[1]
                and e[2][1] == "GOOD"
                for e in conn_fail.events
            )
        )
        self.assertGreaterEqual(sum(1 for e in conn_fail.events if e[0] == "commit"), 3)  # dict + failed log + GOOD


if __name__ == "__main__":
    unittest.main()
