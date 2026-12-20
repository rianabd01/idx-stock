#!/usr/bin/env python3
"""Parser XBRL resmi BEI (instance.zip) ke skema PostgreSQL idx-stock.

Menggunakan mapping eksplisit di fs_feature/mappings/:
  - xbrl_dei_mapping.json   (metadata idx-dei, Taxonomy.xsd, linkbase regex, FX sanity)
  - accounts_seed.json      (kamus financial_accounts)
  - account_aliases.json    (mapping tag idx-cor -> account_code)

Penggunaan:
    python fs_feature/parse_idx_xbrl.py fs_feature/instance.zip --dry-run
    python fs_feature/parse_idx_xbrl.py --all-subfolders
"""

from __future__ import annotations

import argparse
import calendar
import hashlib
import json
import os
import re
import sys
import time
import zipfile
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from lxml import etree

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent
MAPPINGS_DIR = BASE_DIR / "mappings"
ENV_FILE = REPO_ROOT / "apps" / "api" / ".env"

API_DIR = REPO_ROOT / "apps" / "api"
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app.core.financials_metrics import (  # noqa: E402
    compact_key,
    compute_report_highlights,
    infer_value_type,
)

XBRL_NS = "{http://www.xbrl.org/2003/instance}"
LINK_NS = "{http://www.xbrl.org/2003/linkbase}"
XLINK_HREF = "{http://www.w3.org/1999/xlink}href"

TWO_DP = Decimal("0.01")
FOUR_DP = Decimal("0.0001")
_MIN_IMPLIED_SHARES = Decimal("1e6")
_MAX_IMPLIED_SHARES = Decimal("2e12")
_NPF_FRACTION_ACCOUNTS = frozenset({"bk.npl_gross_pct", "bk.npf_net_pct"})
_CONT_OPS_RE = re.compile(r"^(total)?profitlossfromcontinuingoperations$")
_DISC_OPS_RE = re.compile(r"^(total)?profitlossfromdiscontinuedoperations$")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def parse_decimal(text: Any) -> Decimal | None:
    if text is None:
        return None
    s = str(text).strip()
    if not s:
        return None
    try:
        return Decimal(s)
    except (InvalidOperation, AttributeError):
        return None


def match_prefix_map(raw_val: str, mapping: dict[str, Any]) -> Any:
    if not raw_val:
        return None
    low = raw_val.lower()
    for prefix, mapped in mapping.items():
        if prefix.lower() in low:
            return mapped
    return None


def sanitize_period_start(period_start: str | None, period_end: str, period_months: int) -> tuple[str, str | None]:
    """Pastikan period_start <= period_end; hitung mundur jika emiten salah input (contoh: UNVR Q1 2026)."""
    end_dt = date.fromisoformat(period_end)
    if period_start:
        try:
            start_dt = date.fromisoformat(period_start)
            if start_dt <= end_dt:
                return period_start, None
            warning = f"invalid_period_start:{period_start}>{period_end}"
        except ValueError:
            warning = f"unparseable_period_start:{period_start}"
    else:
        warning = "missing_period_start"

    month_idx = end_dt.month - period_months + 1
    year = end_dt.year
    while month_idx <= 0:
        month_idx += 12
        year -= 1
    computed = date(year, month_idx, 1)
    # Guard against weird period_end days
    if computed > end_dt:
        last_day = calendar.monthrange(end_dt.year, end_dt.month)[1]
        computed = date(end_dt.year, end_dt.month, min(1, last_day))
    return computed.isoformat(), f"{warning}->derived:{computed.isoformat()}"


def validate_fx_rate(
    currency: str,
    raw_rate: Decimal | None,
    dei_map: dict[str, Any],
) -> tuple[Decimal | None, str | None, str | None]:
    """Validasi kewajaran kurs USD/IDR dari filing (tangkap kasus INKP 16.993 vs 16993)."""
    if currency == "IDR":
        return None, None, None
    if raw_rate is None:
        return None, None, "missing_filing_fx_rate"
    if currency == "USD":
        sanity = dei_map.get("fx_sanity", {})
        lo = Decimal(str(sanity.get("min_usd_idr", 10000)))
        hi = Decimal(str(sanity.get("max_usd_idr", 30000)))
        if not (lo <= raw_rate <= hi):
            return None, None, f"rejected_fx_outlier:{raw_rate}"
    return raw_rate, "filing_disclosed", None


def extract_taxonomy_info(xsd_bytes: bytes | None, dei_map: dict[str, Any]) -> dict[str, Any]:
    info: dict[str, Any] = {
        "taxonomy_type": "general",
        "target_namespace": None,
        "bs_format": None,
        "is_format": None,
        "cf_format": None,
    }
    if not xsd_bytes:
        return info

    root = etree.fromstring(xsd_bytes)
    tns = root.get("targetNamespace") or ""
    info["target_namespace"] = tns
    m = re.search(dei_map["entry_point_pattern"], tns)
    if m:
        ep = m.group(1).lower()
        info["taxonomy_type"] = dei_map["taxonomy_type_map"].get(ep, "general")

    regex_hints = dei_map.get("linkbase_format_regex", {})
    for ref in root.findall(f".//{LINK_NS}linkbaseRef"):
        href = ref.get(XLINK_HREF) or ""
        for col, pairs in regex_hints.items():
            if info[col] is not None:
                continue
            for pat, val in pairs:
                if re.search(pat, href):
                    info[col] = val
                    break
    return info


def build_maps(accounts_seed: dict, aliases_seed: dict):
    accounts_by_code = {a["code"]: a for a in accounts_seed["accounts"]}
    alias_lookup: dict[tuple[str, str, str, str], str] = {}
    for row in aliases_seed["aliases"]:
        key = (
            row["source_type"],
            row["source_key"],
            row.get("taxonomy_type", ""),
            row.get("accounting_standard", ""),
        )
        alias_lookup[key] = row["account_code"]
    return accounts_by_code, alias_lookup


def resolve_alias(
    alias_lookup: dict,
    source_type: str,
    raw_key: str,
    taxonomy_type: str,
    accounting_standard: str,
) -> str | None:
    lookup_key = raw_key.lower() if source_type == "idx_xlsx" else raw_key
    for key in (
        (source_type, lookup_key, taxonomy_type, accounting_standard),
        (source_type, lookup_key, taxonomy_type, ""),
        (source_type, lookup_key, "", accounting_standard),
        (source_type, lookup_key, "", ""),
    ):
        if key in alias_lookup:
            return alias_lookup[key]
    return None


def classify_statement_type(account: dict | None, raw_key: str, period_basis: str) -> tuple[str, str | None]:
    if account is not None:
        st = account["statement_type"]
        if st == "balance_sheet":
            c = account["code"]
            if "temp_syirkah" in c:
                return st, "temp_syirkah"
            if any(k in c for k in ("asset", "cash", "loan")):
                return st, "asset"
            if any(k in c for k in ("liabilit", "lease", "deposit")):
                return st, "liability"
            return st, "equity"
        if st == "cash_flow":
            return st, "op" if "operating" in account["code"] else "inv"
        if st == "income_statement":
            return st, "profit"
        return st, None

    if period_basis == "instant":
        return "balance_sheet", None
    if any(k in raw_key for k in ("CashFlow", "PaymentsFor", "ProceedsFrom")):
        return "cash_flow", None
    return "income_statement", None


def _by_code(items: list[dict]) -> dict[str, Decimal]:
    out: dict[str, Decimal] = {}
    for it in items:
        if it["account_code"]:
            out[it["account_code"]] = it["amount"]
    return out


def run_accounting_checks(items: list[dict]) -> list[tuple[str, bool, str]]:
    m = _by_code(items)
    results: list[tuple[str, bool, str]] = []

    if all(k in m for k in ("bs.total_assets", "bs.current_assets", "bs.non_current_assets")):
        rhs = m["bs.current_assets"] + m["bs.non_current_assets"]
        results.append(("Assets == Current + NonCurrent", m["bs.total_assets"] == rhs, f"{m['bs.total_assets']} vs {rhs}"))

    if "bk.liab_temp_equity_total" in m and "bs.total_assets" in m:
        results.append(("Assets == Liab + TempSyirkah + Equity", m["bs.total_assets"] == m["bk.liab_temp_equity_total"], f"{m['bs.total_assets']} vs {m['bk.liab_temp_equity_total']}"))
    elif all(k in m for k in ("bs.total_assets", "bs.total_liabilities", "bs.total_equity")):
        rhs = m["bs.total_liabilities"] + m["bs.total_equity"]
        results.append(("Assets == Liabilities + Equity", m["bs.total_assets"] == rhs, f"{m['bs.total_assets']} vs {rhs}"))

    if all(k in m for k in ("is.gross_profit", "is.revenue", "is.cost_of_revenue")):
        rhs = m["is.revenue"] - m["is.cost_of_revenue"]
        results.append(("GrossProfit == Revenue - COGS", m["is.gross_profit"] == rhs, f"{m['is.gross_profit']} vs {rhs}"))

    if all(k in m for k in ("is.net_income_total", "is.net_income_parent", "is.net_income_nci")):
        rhs = m["is.net_income_parent"] + m["is.net_income_nci"]
        results.append(("ProfitLoss == Parent + NCI", m["is.net_income_total"] == rhs, f"{m['is.net_income_total']} vs {rhs}"))

    return results


def rescale_per_share_items(
    items: list[dict[str, Any]],
    rounding_scale: int,
    accounts_by_code: dict[str, dict[str, Any]],
    warnings: list[str],
) -> None:
    """Post-pass generic EPS rescaling shared by XBRL and XLSX parsers."""
    if rounding_scale <= 1:
        return
    scale_dec = Decimal(rounding_scale)
    ni_cont: Decimal | None = None
    ni_disc: Decimal | None = None
    ni_parent: Decimal | None = None

    for it in items:
        if it["statement_type"] != "income_statement":
            continue
        ck = compact_key(it["raw_key"])
        if _CONT_OPS_RE.match(ck):
            ni_cont = it["amount"]
        elif _DISC_OPS_RE.match(ck):
            ni_disc = it["amount"]
        if it["account_code"] == "is.net_income_parent":
            ni_parent = it["amount"]

    for it in items:
        if it["statement_type"] != "income_statement":
            continue
        acc = accounts_by_code.get(it["account_code"]) if it["account_code"] else None
        vtype = infer_value_type(
            acc["value_type"] if acc else None,
            it["raw_key"],
            it["statement_type"],
            (it.get("extra") or {}).get("unit_ref"),
        )
        if vtype != "per_share":
            continue
        raw_eps = it["raw_amount"]
        if raw_eps is None or raw_eps == 0:
            continue
        is_disc = "discontinued" in (it["raw_key"] or "").lower()
        ni = ni_disc if is_disc else (ni_cont if (ni_cont is not None and ni_cont != 0) else ni_parent)
        if ni is None or ni == 0:
            continue
        implied_raw = abs(ni / raw_eps)
        implied_scaled = abs(ni / (raw_eps * scale_dec))
        if implied_raw > _MAX_IMPLIED_SHARES and _MIN_IMPLIED_SHARES <= implied_scaled <= _MAX_IMPLIED_SHARES:
            new_amt = raw_eps * scale_dec
            it["amount"] = new_amt
            warnings.append(f"rescaled_per_share:{it['raw_key']}:{raw_eps}->{new_amt}")


def compute_highlight(report: dict, items: list[dict], warnings: list[str] | None = None) -> dict[str, Any]:
    items_by_stmt: dict[str, list[dict[str, Any]]] = {
        "balance_sheet": [],
        "income_statement": [],
        "cash_flow": [],
        "equity_change": [],
        "note": [],
    }
    for it in items:
        items_by_stmt.setdefault(it["statement_type"], []).append(it)

    fx_close = Decimal("1") if report["currency"] == "IDR" else report.get("fx_closing_rate")
    fx_avg = Decimal("1") if report["currency"] == "IDR" else report.get("fx_average_rate")
    computed = compute_report_highlights(
        items_by_stmt,
        period_label=f"{report['fiscal_year']}-{report['fiscal_period']}",
        period_months=int(report["period_months"]),
        currency=report["currency"],
        taxonomy_type=report.get("taxonomy_type") or "",
        fx_closing_rate=fx_close,
        fx_average_rate=fx_avg,
    )
    fx_ok = report["currency"] == "IDR" or (fx_close is not None and fx_avg is not None)
    return {
        "ticker": report["ticker"],
        "fiscal_year": report["fiscal_year"],
        "fiscal_period": report["fiscal_period"],
        "period_months": report["period_months"],
        "period_end": report["period_end"],
        "taxonomy_type": report["taxonomy_type"],
        "currency": report["currency"],
        **computed,
        "extra_metrics": {
            "fx_status": "ok" if fx_ok else "missing_period_fx_rate",
            "warnings": warnings or [],
        },
    }


def humanize_xbrl_tag(tag: str, bilingual_labels: dict[str, dict[str, str]] | None = None) -> tuple[str, str]:
    if bilingual_labels:
        nk = re.sub(r"[^a-z0-9]", "", tag.lower())
        hit = bilingual_labels.get(nk) or bilingual_labels.get("total" + nk)
        if hit:
            return hit["label_id"], hit["label_en"]
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", tag)
    s = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", s)
    nice = s.strip().capitalize()
    return nice, nice


def detect_section_by_sequence(raw_keys: list[str]) -> list[str]:
    """Tentukan statement_type berdasarkan urutan blok resmi IDX XBRL: BS -> PL -> CE -> CF -> Note."""
    bs_end_idx = None
    ce_start_idx = None
    ce_end_idx = None
    cf_end_idx = None

    for i, k in enumerate(raw_keys):
        if bs_end_idx is None and k in ("LiabilitiesAndEquity", "LiabilitiesTemporarySyirkahFundsAndEquity"):
            bs_end_idx = i
        elif ce_start_idx is None and k in ("BalanceBeforeRestatementAtBeginningOfPeriod", "EquityPositionBeginningOfThePeriod"):
            ce_start_idx = i
        elif ce_start_idx is not None and ce_end_idx is None and k == "EquityPositionEndOfThePeriod":
            ce_end_idx = i
        elif cf_end_idx is None and k in ("CashAndCashEquivalentsCashFlows", "CashAndCashEquivalentsAtEndOfPeriod"):
            cf_end_idx = i

    sections: list[str] = []
    for i, k in enumerate(raw_keys):
        if bs_end_idx is not None and i <= bs_end_idx:
            sections.append("balance_sheet")
        elif ce_start_idx is not None and i < ce_start_idx:
            sections.append("income_statement")
        elif ce_start_idx is not None and ce_end_idx is not None and ce_start_idx <= i <= ce_end_idx:
            sections.append("equity_change")
        elif cf_end_idx is not None and (ce_end_idx is not None and ce_end_idx < i <= cf_end_idx):
            sections.append("cash_flow")
        elif cf_end_idx is not None and i > cf_end_idx:
            sections.append("note")
        elif ce_start_idx is None and bs_end_idx is not None and i > bs_end_idx:
            # Fallback jika tidak ada blok CE eksplisit
            if cf_end_idx is not None and i <= cf_end_idx:
                sections.append("cash_flow" if any(t in k for t in ("CashFlowsFrom", "PaymentsOf", "PaymentsFor", "ProceedsFrom", "NetIncreaseDecreaseInCash")) else "income_statement")
            else:
                sections.append("income_statement")
        else:
            sections.append("note")
    return sections


def parse_xbrl_zip(zip_path: Path, dei_map: dict, accounts_by_code: dict, alias_lookup: dict) -> dict[str, Any]:
    zip_bytes = zip_path.read_bytes()
    file_hash = sha256_bytes(zip_bytes)
    warnings: list[str] = []

    with zipfile.ZipFile(zip_path) as zf:
        names = zf.namelist()
        xbrl_name = next((n for n in names if n.lower().endswith(".xbrl")), None)
        if not xbrl_name:
            xbrl_name = next((n for n in names if n.lower().endswith(".xml")), None)
        if not xbrl_name:
            raise ValueError(f"Tidak ada file .xbrl/.xml di dalam {zip_path}")
        xsd_name = next((n for n in names if n.lower().endswith(".xsd")), None)
        xbrl_bytes = zf.read(xbrl_name)
        xsd_bytes = zf.read(xsd_name) if xsd_name else None

    tax_info = extract_taxonomy_info(xsd_bytes, dei_map)
    root = etree.fromstring(xbrl_bytes)

    nondim_contexts: dict[str, dict[str, str]] = {}
    for ctx in root.findall(f"{XBRL_NS}context"):
        if any(etree.QName(d).localname in ("explicitMember", "typedMember") for d in ctx.iter()):
            continue
        per = ctx.find(f"{XBRL_NS}period")
        if per is not None:
            nondim_contexts[ctx.get("id")] = {
                etree.QName(ch).localname: (ch.text or "").strip() for ch in per
            }

    dei_raw: dict[str, str] = {}
    field_map = dei_map["dei_field_map"]
    for el in root:
        qn = etree.QName(el)
        if not qn.namespace or not qn.namespace.endswith("/dei"):
            continue
        txt = (el.text or "").strip()
        if not txt:
            continue
        mapped_name = field_map.get(qn.localname)
        if mapped_name:
            dei_raw[mapped_name] = txt

    cur_inst_ctx = dei_map["contexts"]["current_instant"]
    cur_dur_ctx = dei_map["contexts"]["current_duration"]

    period_meta = match_prefix_map(dei_raw.get("submission_period", ""), dei_map["period_map"]) or {
        "fiscal_period": "FY",
        "period_months": 12,
    }
    raw_start = dei_raw.get("period_start") or nondim_contexts.get(cur_dur_ctx, {}).get("startDate")
    period_end = dei_raw.get("period_end") or nondim_contexts.get(cur_inst_ctx, {}).get("instant")
    if not period_end:
        raise ValueError("CurrentPeriodEndDate tidak ditemukan di file XBRL")
    period_start, start_warn = sanitize_period_start(raw_start, period_end, period_meta["period_months"])
    if start_warn:
        warnings.append(start_warn)
    fiscal_year = int(period_end[:4])

    currency = match_prefix_map(dei_raw.get("presentation_currency", ""), dei_map["currency_map"]) or "IDR"
    rounding_scale = int(match_prefix_map(dei_raw.get("presentation_rounding", ""), dei_map["rounding_scale_map"]) or 1)
    audit_status = match_prefix_map(dei_raw.get("audit_status_raw", ""), dei_map["audit_status_map"]) or "unaudited"
    entity_scope = match_prefix_map(dei_raw.get("entity_scope_raw", ""), dei_map["entity_scope_map"]) or "consolidated"
    accounting_standard = dei_raw.get("accounting_standard") or "PSAK"

    fx_raw = parse_decimal(dei_raw.get("filing_fx_rate"))
    fx_close, fx_source, fx_warn = validate_fx_rate(currency, fx_raw, dei_map)
    if fx_warn:
        warnings.append(fx_warn)

    filed_date = dei_raw.get("filed_at")
    filed_at = f"{filed_date}T00:00:00+07:00" if filed_date else None

    raw_facts: list[tuple[Any, str, str, Decimal, str | None]] = []
    for el in root:
        qn = etree.QName(el)
        if not qn.namespace or not qn.namespace.endswith("/cor"):
            continue
        ctx = el.get("contextRef")
        if ctx not in (cur_inst_ctx, cur_dur_ctx):
            continue
        if el.get("unitRef") is None:
            continue
        dec_val = parse_decimal(el.text)
        if dec_val is None:
            continue
        raw_facts.append((el, qn.localname, ctx, dec_val, el.get("decimals")))

    seq_sections = detect_section_by_sequence([f[1] for f in raw_facts])

    items: list[dict[str, Any]] = []
    decimals_seen: set[str] = set()
    unmapped_count = 0
    sort_idx = 0
    seen_keys: set[tuple[str, str, str]] = set()

    labels_path = MAPPINGS_DIR / "idx_bilingual_labels.json"
    bilingual_labels = load_json(labels_path).get("labels", {}) if labels_path.exists() else {}

    for (el, raw_key, ctx, dec_val, d_attr), statement_type in zip(raw_facts, seq_sections):
        period_basis = "instant" if ctx == cur_inst_ctx else "ytd"
        account_code = resolve_alias(alias_lookup, "idx_xbrl", raw_key, tax_info["taxonomy_type"], accounting_standard)
        account = accounts_by_code.get(account_code) if account_code else None
        _, section_code = classify_statement_type(account, raw_key, period_basis)

        dedup_key = (statement_type, raw_key, period_basis)
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        if account_code is None:
            unmapped_count += 1
        sort_idx += 10
        if d_attr:
            decimals_seen.add(d_attr)

        nice_id, nice_en = humanize_xbrl_tag(raw_key, bilingual_labels)
        amount = dec_val
        # shortcut: asumsi rasio NPF/NPL XBRL BEI memakai fraksi desimal (< 0.25), upgrade bila ada emiten melapor > 25% atau skala persen langsung
        if account_code in _NPF_FRACTION_ACCOUNTS and Decimal("0") < abs(dec_val) < Decimal("0.25"):
            amount = dec_val * Decimal("100")

        items.append(
            {
                "statement_type": statement_type,
                "section_code": section_code,
                "account_code": account_code,
                "raw_key": raw_key,
                "raw_label": account["label_id"] if account else nice_id,
                "raw_amount": dec_val,
                "amount": amount,
                "period_basis": period_basis,
                "sort_order": account["sort_order"] if account else 1000 + sort_idx,
                "is_total": raw_key in {
                    "Assets", "CurrentAssets", "NonCurrentAssets",
                    "Liabilities", "CurrentLiabilities", "NonCurrentLiabilities",
                    "Equity", "EquityAttributableToEquityOwnersOfParentEntity",
                    "LiabilitiesTemporarySyirkahFundsAndEquity",
                    "SalesAndRevenue", "GrossProfit", "ProfitLossBeforeIncomeTax",
                    "ProfitLoss", "ProfitLossAttributableToParentEntity",
                    "OtherComprehensiveIncomeAfterTax", "ComprehensiveIncome",
                    "OtherComprehensiveIncomeThatWillNotBeReclassifiedToProfitOrLossAfterTax",
                    "OtherComprehensiveIncomeThatMayBeReclassifiedToProfitOrLossAfterTax",
                    "NetCashFlowsReceivedFromUsedInOperatingActivities",
                    "NetCashFlowsReceivedFromUsedInInvestingActivities",
                    "NetCashFlowsReceivedFromUsedInFinancingActivities",
                    "NetIncreaseDecreaseInCashAndCashEquivalents",
                },
                "extra": {
                    "unit_ref": el.get("unitRef"),
                    "decimals": d_attr,
                    "context_ref": ctx,
                    "label_en": account["label_en"] if account else nice_en,
                },
            }
        )

    company_profile = {
        "ticker": dei_raw["ticker"].upper(),
        "company_name": dei_raw.get("company_name") or dei_raw["ticker"].upper(),
        "sector": dei_raw.get("sector"),
        "subsector": dei_raw.get("subsector"),
    }

    report = {
        "ticker": company_profile["ticker"],
        "fiscal_year": fiscal_year,
        "fiscal_period": period_meta["fiscal_period"],
        "period_start": period_start,
        "period_end": period_end,
        "period_months": period_meta["period_months"],
        "audit_status": audit_status,
        "entity_scope": entity_scope,
        "taxonomy_type": tax_info["taxonomy_type"],
        "is_sharia": "syariah" in (dei_raw.get("main_industry") or "").lower() or "sharia" in tax_info["taxonomy_type"],
        "accounting_standard": accounting_standard,
        "bs_format": tax_info["bs_format"],
        "is_format": tax_info["is_format"],
        "cf_format": tax_info["cf_format"],
        "revision_no": 1,
        "is_restated": False,
        "is_latest": True,
        "currency": currency,
        "functional_currency": currency,
        "unit_scale": 1,
        "fx_closing_rate": fx_close,
        "fx_average_rate": None,
        "fx_rate_source": fx_source,
        "source_type": "idx_xbrl",
        "source_url": str(zip_path),
        "file_hash": file_hash,
        "filed_at": filed_at,
        "raw_meta": {
            "zip_file": zip_path.name,
            "target_namespace": tax_info["target_namespace"],
            "main_industry": dei_raw.get("main_industry"),
            "industry": dei_raw.get("industry"),
            "subindustry": dei_raw.get("subindustry"),
            "presentation_rounding": dei_raw.get("presentation_rounding"),
            "decimals_seen": sorted(decimals_seen),
            "xbrl_already_full_unit": True,
            "filing_fx_rate_raw": dei_raw.get("filing_fx_rate"),
            "warnings": warnings,
        },
    }

    rescale_per_share_items(items, rounding_scale, accounts_by_code, warnings)
    checks = run_accounting_checks(items)
    highlight = compute_highlight(report, items, warnings=warnings)

    return {
        "company_profile": company_profile,
        "report": report,
        "items": items,
        "highlight": highlight,
        "unmapped_items_count": unmapped_count,
        "checks": checks,
        "warnings": warnings,
    }


def upsert_accounts_topological(cur, accounts: list[dict]) -> None:
    remaining = list(accounts)
    inserted: set[str] = set()
    while remaining:
        batch = [a for a in remaining if a["parent_code"] is None or a["parent_code"] in inserted]
        if not batch:
            raise RuntimeError(f"Circular atau missing parent_code: {[a['code'] for a in remaining]}")
        for a in batch:
            cur.execute(
                """
                INSERT INTO financial_accounts (
                    code, statement_type, taxonomy_type, accounting_standard,
                    label_id, label_en, value_type, is_instant, parent_code, normal_sign, sort_order
                )
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                ON CONFLICT (code) DO UPDATE SET
                    statement_type = EXCLUDED.statement_type,
                    taxonomy_type = EXCLUDED.taxonomy_type,
                    accounting_standard = EXCLUDED.accounting_standard,
                    label_id = EXCLUDED.label_id,
                    label_en = EXCLUDED.label_en,
                    value_type = EXCLUDED.value_type,
                    is_instant = EXCLUDED.is_instant,
                    parent_code = EXCLUDED.parent_code,
                    normal_sign = EXCLUDED.normal_sign,
                    sort_order = EXCLUDED.sort_order
                """,
                (
                    a["code"], a["statement_type"], a["taxonomy_type"], a["accounting_standard"],
                    a["label_id"], a["label_en"], a["value_type"], a["is_instant"],
                    a["parent_code"], a["normal_sign"], a["sort_order"],
                ),
            )
            inserted.add(a["code"])
        remaining = [a for a in remaining if a["code"] not in inserted]


def write_batch_to_db(
    parsed_list: list[dict],
    accounts_seed: dict,
    aliases_seed: dict,
    *,
    force: bool = False,
) -> list[int]:
    import psycopg
    from psycopg.types.json import Jsonb

    load_dotenv(ENV_FILE)
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise RuntimeError(f"DATABASE_URL tidak ditemukan di {ENV_FILE}")

    report_ids: list[int] = []
    skipped_count = 0
    failed_count = 0
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            upsert_accounts_topological(cur, accounts_seed["accounts"])
            cur.executemany(
                """
                INSERT INTO financial_account_aliases (
                    source_type, source_key, account_code, taxonomy_type, accounting_standard
                )
                VALUES (%s,%s,%s,%s,%s)
                ON CONFLICT (source_type, source_key, taxonomy_type, accounting_standard)
                DO UPDATE SET account_code = EXCLUDED.account_code
                """,
                [
                    (
                        al["source_type"], al["source_key"], al["account_code"],
                        al.get("taxonomy_type", ""), al.get("accounting_standard", ""),
                    )
                    for al in aliases_seed["aliases"]
                ],
            )
        # Commit canonical dictionary before per-report loop so a single report rollback never drops accounts.
        conn.commit()

        for parsed in parsed_list:
            t0 = time.perf_counter()
            r = parsed["report"]
            items = parsed["items"]
            try:
                with conn.cursor() as cur:
                    if not force and r.get("file_hash"):
                        cur.execute(
                            """
                            SELECT id, file_hash, items_count
                            FROM financial_reports
                            WHERE ticker = %s AND fiscal_year = %s AND fiscal_period = %s
                              AND period_months = %s AND entity_scope = %s AND revision_no = %s
                            """,
                            (
                                r["ticker"], r["fiscal_year"], r["fiscal_period"],
                                r["period_months"], r["entity_scope"], r["revision_no"],
                            ),
                        )
                        existing = cur.fetchone()
                        if existing and existing[1] == r["file_hash"] and existing[2] == len(items):
                            existing_id = int(existing[0])
                            report_ids.append(existing_id)
                            skipped_count += 1
                            duration_ms = int((time.perf_counter() - t0) * 1000)
                            cur.execute(
                                """
                                INSERT INTO financial_ingest_logs (
                                    report_id, ticker, source_type, source_url, status,
                                    unmapped_items_count, duration_ms, error_message, meta
                                )
                                VALUES (%s,%s,%s,%s,'skipped',%s,%s,NULL,%s)
                                """,
                                (
                                    existing_id, r["ticker"], r["source_type"], r["source_url"],
                                    parsed["unmapped_items_count"], duration_ms,
                                    Jsonb({"reason": "unchanged_file_hash", "total_items": len(items)}),
                                ),
                            )
                            conn.commit()
                            continue

                    cp = parsed["company_profile"]
                    cp_hash = sha256_bytes(json.dumps(cp, sort_keys=True).encode("utf-8"))
                    cur.execute(
                        """
                        INSERT INTO company_profiles (ticker, company_name, sector, subsector, source_path, profile_hash)
                        VALUES (%s,%s,%s,%s,%s,%s)
                        ON CONFLICT (ticker) DO UPDATE SET
                            sector = COALESCE(NULLIF(company_profiles.sector, ''), EXCLUDED.sector),
                            subsector = COALESCE(NULLIF(company_profiles.subsector, ''), EXCLUDED.subsector),
                            updated_at = now()
                        """,
                        (cp["ticker"], cp["company_name"], cp["sector"], cp["subsector"], f"{r['source_type']}://{cp['ticker']}", cp_hash),
                    )

                    if r["is_latest"]:
                        cur.execute(
                            """
                            UPDATE financial_reports
                            SET is_latest = false, updated_at = now()
                            WHERE ticker = %s AND fiscal_year = %s AND fiscal_period = %s
                              AND period_months = %s AND entity_scope = %s AND revision_no <> %s
                            """,
                            (r["ticker"], r["fiscal_year"], r["fiscal_period"], r["period_months"], r["entity_scope"], r["revision_no"]),
                        )

                    cur.execute(
                        """
                        INSERT INTO financial_reports (
                            ticker, fiscal_year, fiscal_period, period_start, period_end, period_months,
                            audit_status, entity_scope, taxonomy_type, is_sharia, accounting_standard,
                            bs_format, is_format, cf_format, revision_no, is_restated, is_latest,
                            currency, functional_currency, unit_scale, fx_closing_rate, fx_average_rate,
                            fx_rate_source, source_type, source_url, file_hash, filed_at, raw_meta, items_count
                        )
                        VALUES (
                            %s,%s,%s,%s,%s,%s,
                            %s,%s,%s,%s,%s,
                            %s,%s,%s,%s,%s,%s,
                            %s,%s,%s,%s,%s,
                            %s,%s,%s,%s,%s,%s,%s
                        )
                        ON CONFLICT (ticker, fiscal_year, fiscal_period, period_months, entity_scope, revision_no)
                        DO UPDATE SET
                            period_start = EXCLUDED.period_start,
                            period_end = EXCLUDED.period_end,
                            audit_status = EXCLUDED.audit_status,
                            taxonomy_type = EXCLUDED.taxonomy_type,
                            bs_format = EXCLUDED.bs_format,
                            is_format = EXCLUDED.is_format,
                            cf_format = EXCLUDED.cf_format,
                            is_latest = EXCLUDED.is_latest,
                            currency = EXCLUDED.currency,
                            functional_currency = EXCLUDED.functional_currency,
                            unit_scale = EXCLUDED.unit_scale,
                            fx_closing_rate = COALESCE(EXCLUDED.fx_closing_rate, financial_reports.fx_closing_rate),
                            fx_rate_source = COALESCE(EXCLUDED.fx_rate_source, financial_reports.fx_rate_source),
                            source_type = EXCLUDED.source_type,
                            source_url = EXCLUDED.source_url,
                            file_hash = EXCLUDED.file_hash,
                            filed_at = EXCLUDED.filed_at,
                            raw_meta = EXCLUDED.raw_meta,
                            items_count = EXCLUDED.items_count,
                            updated_at = now()
                        RETURNING id, fx_closing_rate, fx_average_rate
                        """,
                        (
                            r["ticker"], r["fiscal_year"], r["fiscal_period"], r["period_start"], r["period_end"], r["period_months"],
                            r["audit_status"], r["entity_scope"], r["taxonomy_type"], r["is_sharia"], r["accounting_standard"],
                            r["bs_format"], r["is_format"], r["cf_format"], r["revision_no"], r["is_restated"], r["is_latest"],
                            r["currency"], r["functional_currency"], r["unit_scale"], r["fx_closing_rate"], r["fx_average_rate"],
                            r["fx_rate_source"], r["source_type"], r["source_url"], r["file_hash"], r["filed_at"], Jsonb(r["raw_meta"]),
                            len(items),
                        ),
                    )
                    report_id, persisted_fx_close, persisted_fx_avg = cur.fetchone()
                    report_id = int(report_id)
                    report_ids.append(report_id)

                    cur.execute("DELETE FROM financial_statement_items WHERE report_id = %s", (report_id,))
                    cur.executemany(
                        """
                        INSERT INTO financial_statement_items (
                            report_id, statement_type, section_code, account_code, raw_key, raw_label,
                            raw_amount, amount, period_basis, sort_order, is_total, extra
                        )
                        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                        ON CONFLICT (report_id, statement_type, raw_key, period_basis)
                        DO UPDATE SET
                            section_code = EXCLUDED.section_code,
                            account_code = EXCLUDED.account_code,
                            raw_label = EXCLUDED.raw_label,
                            raw_amount = EXCLUDED.raw_amount,
                            amount = EXCLUDED.amount,
                            extra = EXCLUDED.extra
                        """,
                        [
                            (
                                report_id, it["statement_type"], it["section_code"], it["account_code"],
                                it["raw_key"], it["raw_label"], it["raw_amount"], it["amount"],
                                it["period_basis"], it["sort_order"], it["is_total"], Jsonb(it["extra"]),
                            )
                            for it in items
                        ],
                    )

                    h = parsed["highlight"]
                    if (persisted_fx_close, persisted_fx_avg) != (r["fx_closing_rate"], r["fx_average_rate"]):
                        recomputed = compute_highlight(
                            {**r, "fx_closing_rate": persisted_fx_close, "fx_average_rate": persisted_fx_avg},
                            items,
                            warnings=parsed.get("warnings"),
                        )
                        caller_extra = {
                            k: v for k, v in (h.get("extra_metrics") or {}).items()
                            if k not in ("fx_status", "warnings")
                        }
                        recomputed["extra_metrics"] = {**caller_extra, **recomputed["extra_metrics"]}
                        h = recomputed

                    cur.execute(
                        """
                        INSERT INTO financial_highlights (
                            report_id, ticker, fiscal_year, fiscal_period, period_months, period_end,
                            taxonomy_type, currency, revenue, gross_profit, operating_income,
                            net_income_total, net_income_parent, ebitda,
                            total_assets, total_liabilities, total_equity_parent, cash_and_equivalents, total_debt,
                            operating_cash_flow, capex, free_cash_flow, eps_basic,
                            net_interest_income, total_loans, total_deposits, casa_pct,
                            revenue_idr, net_income_parent_idr, total_assets_idr, total_equity_parent_idr,
                            fx_closing_rate_used, fx_average_rate_used,
                            npm_pct, roa_pct, roe_pct, der, current_ratio, extra_metrics, computed_at
                        )
                        VALUES (
                            %s,%s,%s,%s,%s,%s,
                            %s,%s,%s,%s,%s,
                            %s,%s,%s,
                            %s,%s,%s,%s,%s,
                            %s,%s,%s,%s,
                            %s,%s,%s,%s,
                            %s,%s,%s,%s,
                            %s,%s,
                            %s,%s,%s,%s,%s,%s,now()
                        )
                        ON CONFLICT (report_id) DO UPDATE SET
                            revenue = EXCLUDED.revenue,
                            gross_profit = EXCLUDED.gross_profit,
                            operating_income = EXCLUDED.operating_income,
                            net_income_total = EXCLUDED.net_income_total,
                            net_income_parent = EXCLUDED.net_income_parent,
                            ebitda = EXCLUDED.ebitda,
                            total_assets = EXCLUDED.total_assets,
                            total_liabilities = EXCLUDED.total_liabilities,
                            total_equity_parent = EXCLUDED.total_equity_parent,
                            cash_and_equivalents = EXCLUDED.cash_and_equivalents,
                            total_debt = EXCLUDED.total_debt,
                            operating_cash_flow = EXCLUDED.operating_cash_flow,
                            capex = EXCLUDED.capex,
                            free_cash_flow = EXCLUDED.free_cash_flow,
                            eps_basic = EXCLUDED.eps_basic,
                            net_interest_income = EXCLUDED.net_interest_income,
                            total_loans = EXCLUDED.total_loans,
                            total_deposits = EXCLUDED.total_deposits,
                            casa_pct = EXCLUDED.casa_pct,
                            revenue_idr = EXCLUDED.revenue_idr,
                            net_income_parent_idr = EXCLUDED.net_income_parent_idr,
                            total_assets_idr = EXCLUDED.total_assets_idr,
                            total_equity_parent_idr = EXCLUDED.total_equity_parent_idr,
                            fx_closing_rate_used = EXCLUDED.fx_closing_rate_used,
                            fx_average_rate_used = EXCLUDED.fx_average_rate_used,
                            npm_pct = EXCLUDED.npm_pct,
                            roa_pct = EXCLUDED.roa_pct,
                            roe_pct = EXCLUDED.roe_pct,
                            der = EXCLUDED.der,
                            current_ratio = EXCLUDED.current_ratio,
                            extra_metrics = COALESCE(financial_highlights.extra_metrics, '{}'::jsonb) || EXCLUDED.extra_metrics,
                            computed_at = now()
                        """,
                        (
                            report_id, h["ticker"], h["fiscal_year"], h["fiscal_period"], h["period_months"], h["period_end"],
                            h["taxonomy_type"], h["currency"], h["revenue"], h["gross_profit"], h["operating_income"],
                            h["net_income_total"], h["net_income_parent"], h["ebitda"],
                            h["total_assets"], h["total_liabilities"], h["total_equity_parent"], h["cash_and_equivalents"], h["total_debt"],
                            h["operating_cash_flow"], h["capex"], h["free_cash_flow"], h["eps_basic"],
                            h["net_interest_income"], h["total_loans"], h["total_deposits"], h["casa_pct"],
                            h["revenue_idr"], h["net_income_parent_idr"], h["total_assets_idr"], h["total_equity_parent_idr"],
                            h["fx_closing_rate_used"], h["fx_average_rate_used"],
                            h["npm_pct"], h["roa_pct"], h["roe_pct"], h["der"], h["current_ratio"], Jsonb(h["extra_metrics"]),
                        ),
                    )

                    duration_ms = int((time.perf_counter() - t0) * 1000)
                    cur.execute(
                        """
                        INSERT INTO financial_ingest_logs (
                            report_id, ticker, source_type, source_url, status,
                            unmapped_items_count, duration_ms, error_message, meta
                        )
                        VALUES (%s,%s,%s,%s,'mapped',%s,%s,NULL,%s)
                        """,
                        (
                            report_id, r["ticker"], r["source_type"], r["source_url"],
                            parsed["unmapped_items_count"], duration_ms,
                            Jsonb({
                                "total_items": len(items),
                                "checks_passed": all(c[1] for c in parsed["checks"]),
                                "warnings": parsed.get("warnings", []),
                            }),
                        ),
                    )
                conn.commit()
            except Exception as exc:
                conn.rollback()
                failed_count += 1
                duration_ms = int((time.perf_counter() - t0) * 1000)
                try:
                    with conn.cursor() as err_cur:
                        err_cur.execute(
                            """
                            INSERT INTO financial_ingest_logs (
                                report_id, ticker, source_type, source_url, status,
                                unmapped_items_count, duration_ms, error_message, meta
                            )
                            VALUES (NULL,%s,%s,%s,'failed',0,%s,%s,%s)
                            """,
                            (
                                r["ticker"], r["source_type"], r["source_url"],
                                duration_ms, str(exc)[:1000], Jsonb({"total_items": len(items)}),
                            ),
                        )
                    conn.commit()
                except Exception:
                    conn.rollback()
                print(f"[ERROR] Gagal menyimpan {r['ticker']} {r['fiscal_year']}-{r['fiscal_period']}: {exc}")
                continue
    if skipped_count or failed_count:
        print(f"Ringkasan batch: written={len(report_ids) - skipped_count}, skipped={skipped_count}, failed={failed_count}")
    return report_ids


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("zip_path", nargs="?", default=str(BASE_DIR / "instance.zip"))
    parser.add_argument("--all-subfolders", action="store_true", help="Parse seluruh fs_feature/*/instance.zip")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true", help="Paksa tulis ulang walau file_hash belum berubah")
    args = parser.parse_args()

    dei_map = load_json(MAPPINGS_DIR / "xbrl_dei_mapping.json")
    accounts_seed = load_json(MAPPINGS_DIR / "accounts_seed.json")
    aliases_seed = load_json(MAPPINGS_DIR / "account_aliases.json")
    accounts_by_code, alias_lookup = build_maps(accounts_seed, aliases_seed)

    if args.all_subfolders:
        paths = sorted(BASE_DIR.glob("*/*.zip"))
    else:
        paths = [Path(args.zip_path)]

    parsed_list = [parse_xbrl_zip(p, dei_map, accounts_by_code, alias_lookup) for p in paths]
    print(f"Parsed {len(parsed_list)} XBRL zip(s):")
    print(f"{'Tick':<6} {'Tax':<14} {'Per':<8} {'Ccy':<4} {'BS':<10} {'IS':<8} {'CF':<7} {'Map/Tot':>8} {'Chk':>4}  Warnings")
    print("-" * 100)
    for rec in parsed_list:
        r = rec["report"]
        ok = all(c[1] for c in rec["checks"])
        mapped = len(rec["items"]) - rec["unmapped_items_count"]
        print(
            f"{r['ticker']:<6} {r['taxonomy_type']:<14} {r['fiscal_year']}-{r['fiscal_period']:<2} "
            f"{r['currency']:<4} {str(r['bs_format']):<10} {str(r['is_format']):<8} {str(r['cf_format']):<7} "
            f"{mapped:>3}/{len(rec['items']):<4} {'OK' if ok else 'FAIL':>4}  {', '.join(rec['warnings'])}"
        )

    if args.dry_run:
        print("\n[dry-run] Tidak ada perubahan ditulis ke DB.")
        return

    ids = write_batch_to_db(parsed_list, accounts_seed, aliases_seed, force=args.force)
    print(f"\nBerhasil memproses {len(ids)} laporan XBRL ke PostgreSQL!")


if __name__ == "__main__":
    main()
