"""Pure financial metrics calculator mirroring the frontend TypeScript engine 1:1.

Mirrors ``apps/web/src/modules/financials/components/computeMetrics.ts`` so
PostgreSQL ``financial_highlights`` values stay strictly aligned with the UI.

Rules:
- Never fabricates missing components (returns ``None`` when inputs are absent).
- Respects no-fallback FX: non-IDR reports without closing/average rates return
  ``None`` for the corresponding ``*_idr`` values.
- Annualizes flow numerators for ROE, ROA, ROIC, and Net Debt/EBITDA using
  ``period_months``.
"""

from __future__ import annotations

import math
import re
from decimal import Decimal
from typing import Any, Iterable, Mapping

_COMPACT_RE = re.compile(r"[\s,()_-]+")
_NOTE_PERCENT_RE = re.compile(
    r"nonperforming(financing|loan)|capitaladequacyratio|netinterestmargin|\bbopo\b",
    re.IGNORECASE,
)


def infer_value_type(
    account_value_type: str | None,
    raw_key: str | None,
    statement_type: str | None = None,
    unit_ref: str | None = None,
) -> str:
    """Resolve canonical display/scaling value_type shared by API and parsers."""
    if account_value_type:
        return account_value_type
    rk = (raw_key or "").lower()
    if "pershare" in rk or "per share" in rk or (unit_ref or "").endswith("PerShares"):
        return "per_share"
    if statement_type == "note" and _NOTE_PERCENT_RE.search(rk):
        return "percent"
    return "currency"

DEBT_LIABILITY_KEYS: frozenset[str] = frozenset(
    {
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
    }
)

CAPEX_KEYS: frozenset[str] = frozenset(
    {
        "paymentsforacquisitionofpropertyplantandequipment",
        "paymentsforacquisitionofpropertyandequipment",
        "paymentsforacquisitionofintangibleassets",
        "paymentsforacquisitionofminingproperties",
        "paymentsforacquisitionofexplorationandevaluationassets",
        "paymentsforacquisitionofoilandgasassets",
        "paymentsforacquisitionofplantationassets",
        "paymentsforacquisitionofinvestmentproperties",
        "paymentsforacquisitionoflandfordevelopment",
    }
)

INVENTORY_KEYS: frozenset[str] = frozenset(
    {
        "currentinventories",
        "inventories",
        "currentlivestockinventories",
    }
)

GIRO_KEYS: frozenset[str] = frozenset(
    {
        "currentaccountsthirdparties",
        "currentaccountsrelatedparties",
        "demanddepositsinclwadiah",
    }
)

SAVING_KEYS: frozenset[str] = frozenset(
    {
        "savingsthirdparties",
        "savingsrelatedparties",
        "savingdepositsinclwadiah",
        "mudharabahsavingdepositsthirdparties",
        "mudharabahsavingdepositsrelatedparties",
    }
)

TIME_DEPOSIT_KEYS: frozenset[str] = frozenset(
    {
        "timedepositsthirdparties",
        "timedepositsrelatedparties",
        "timedeposits",
        "mudharabahtimedepositsthirdparties",
        "mudharabahtimedepositsrelatedparties",
    }
)

LOAN_KEYS: frozenset[str] = frozenset(
    {
        "loansthirdparties",
        "loansrelatedparties",
        "loansandshariafinancingnet",
    }
)


def compact_key(raw: str | None) -> str:
    if not raw:
        return ""
    return _COMPACT_RE.sub("", raw).lower()


def infer_period_months(period_label: str) -> int:
    upper = (period_label or "").upper()
    if upper.endswith("Q1"):
        return 3
    if upper.endswith("Q2"):
        return 6
    if upper.endswith("Q3"):
        return 9
    return 12


def _to_float(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, Decimal):
        f = float(val)
    else:
        try:
            f = float(val)
        except (TypeError, ValueError):
            return None
    return f if math.isfinite(f) else None


def _item_amount(item: Mapping[str, Any] | None) -> float | None:
    if not item:
        return None
    return _to_float(item.get("amount"))


def _item_amount_idr(
    item: Mapping[str, Any] | None,
    *,
    is_idr_report: bool,
    fx_closing_rate: float | None,
    fx_average_rate: float | None,
) -> float | None:
    if not item:
        return None
    amt = _to_float(item.get("amount"))
    if amt is None:
        return None
    if "amount_idr" in item and item.get("amount_idr") is not None:
        return _to_float(item.get("amount_idr"))
    vtype = item.get("value_type") or item.get("account_value_type") or "currency"
    if vtype not in ("currency", "per_share"):
        return None
    if is_idr_report:
        return round(amt, 2)
    rate = fx_closing_rate if item.get("period_basis") == "instant" else fx_average_rate
    if rate is None:
        return None
    return round(amt * rate, 2)


def _find_first(
    items: Iterable[Mapping[str, Any]],
    predicate,
) -> Mapping[str, Any] | None:
    for it in items:
        if predicate(it, compact_key(it.get("raw_key"))):
            return it
    return None


def _sum_matching(
    items: Iterable[Mapping[str, Any]],
    keys: frozenset[str],
) -> float | None:
    total = 0.0
    found = False
    for it in items:
        if compact_key(it.get("raw_key")) in keys:
            v = _item_amount(it)
            if v is not None:
                total += v
                found = True
    return total if found else None


def safe_positive_div(
    num: float | None,
    den: float | None,
    multiplier: float = 1.0,
) -> float | None:
    if (
        num is None
        or den is None
        or not math.isfinite(num)
        or not math.isfinite(den)
        or den <= 0
    ):
        return None
    res = (num / den) * multiplier
    return res if math.isfinite(res) else None


def _to_dec(val: float | None) -> Decimal | None:
    if val is None or not math.isfinite(val):
        return None
    return Decimal(str(val))


def compute_report_highlights(
    items_by_statement: Mapping[str, list[Mapping[str, Any]]],
    *,
    period_label: str,
    period_months: int | None = None,
    currency: str,
    taxonomy_type: str = "",
    fx_closing_rate: Any = None,
    fx_average_rate: Any = None,
) -> dict[str, Decimal | None]:
    """Compute canonical YTD highlights matching ``computeMetrics.ts``.

    Returns a dictionary keyed by ``financial_highlights`` column names with
    ``Decimal`` values (or ``None`` when unavailable).
    """
    bs = items_by_statement.get("balance_sheet") or []
    is_items = items_by_statement.get("income_statement") or []
    cf = items_by_statement.get("cash_flow") or []

    is_idr_report = (currency or "").upper() == "IDR"
    fx_close_f = 1.0 if is_idr_report else _to_float(fx_closing_rate)
    fx_avg_f = 1.0 if is_idr_report else _to_float(fx_average_rate)

    months = (
        int(period_months)
        if period_months is not None and int(period_months) > 0
        else infer_period_months(period_label)
    )
    ann_factor = 12.0 / months

    def pick_idr(it: Mapping[str, Any] | None) -> float | None:
        return _item_amount_idr(
            it,
            is_idr_report=is_idr_report,
            fx_closing_rate=fx_close_f,
            fx_average_rate=fx_avg_f,
        )

    # Balance sheet inputs
    total_assets_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.total_assets"
        or k in ("assets", "totalassets"),
    )
    total_liab_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.total_liabilities"
        or k in ("liabilities", "totalliabilities"),
    )
    total_equity_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.total_equity"
        or k in ("equity", "totalequity"),
    )
    equity_parent_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.total_equity_parent"
        or k
        in (
            "equityattributabletoequityownersofparententity",
            "totalequityattributabletoequityownersofparententity",
            "totalequityparent",
        ),
    )
    current_assets_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.current_assets"
        or k in ("currentassets", "totalcurrentassets"),
    )
    current_liab_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") == "bs.current_liabilities"
        or k in ("currentliabilities", "totalcurrentliabilities"),
    )
    cash_item = _find_first(
        bs,
        lambda it, k: it.get("account_code") in ("bs.cash_and_equivalents", "bk.cash")
        or k in ("cashandcashequivalents", "cash"),
    )

    total_assets_raw = _item_amount(total_assets_item)
    total_liab_raw = _item_amount(total_liab_item)
    total_equity_raw = _item_amount(total_equity_item)
    equity_parent_val = _item_amount(equity_parent_item)
    equity_parent_raw = equity_parent_val if equity_parent_val is not None else total_equity_raw
    current_assets_raw = _item_amount(current_assets_item)
    current_liab_raw = _item_amount(current_liab_item)
    cash_raw = _item_amount(cash_item)
    inventory_raw = _sum_matching(bs, INVENTORY_KEYS) or 0.0

    # Income statement inputs
    revenue_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.revenue"
        or k in ("salesandrevenue", "revenue", "totalrevenue"),
    )
    gross_profit_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.gross_profit"
        or k in ("grossprofit", "totalgrossprofit"),
    )
    op_income_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.operating_income"
        or k
        in (
            "incomefromoperations",
            "profitfromoperation",
            "totalprofitfromoperation",
            "operatingprofit",
        ),
    )
    pbt_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.profit_before_tax"
        or k
        in ("profitlossbeforeincometax", "totalprofitlossbeforetax", "incomebeforetax"),
    )
    tax_item = _find_first(
        is_items,
        lambda _it, k: k in ("taxbenefitexpenses", "incometaxexpense"),
    )
    interest_exp_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "bk.interest_expense"
        or k
        in (
            "interestandfinancecosts",
            "interestexpenses",
            "interestexpense",
            "financecosts",
            "interestprofitsharingbonusexpense",
        ),
    )
    da_item = _find_first(
        is_items,
        lambda _it, k: k
        in (
            "depreciationandamortisationexpenses",
            "depreciationexpenses",
            "depreciationandamortization",
        ),
    )
    net_income_total_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.net_income_total"
        or k in ("profitloss", "totalprofitloss", "incomefortheperiod"),
    )
    net_income_parent_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.net_income_parent"
        or k == "profitlossattributabletoparententity",
    )
    eps_basic_item = _find_first(
        is_items,
        lambda it, k: it.get("account_code") == "is.eps_basic"
        or k
        in (
            "basicearningslosspersharefromcontinuingoperations",
            "basicearningspershare",
        ),
    )

    # Banking inputs
    interest_income_item = _find_first(
        is_items,
        lambda _it, k: k in ("interestincome", "interestandprofitsharingincome"),
    )
    interest_income_raw = _item_amount(interest_income_item)
    interest_exp_raw = _item_amount(interest_exp_item)

    nii_raw = (
        interest_income_raw - interest_exp_raw
        if (interest_income_raw is not None and interest_exp_raw is not None)
        else None
    )

    giro_raw = _sum_matching(bs, GIRO_KEYS)
    saving_raw = _sum_matching(bs, SAVING_KEYS)
    time_dep_raw = _sum_matching(bs, TIME_DEPOSIT_KEYS)
    has_giro_and_saving = giro_raw is not None and saving_raw is not None
    dpk_raw = (
        (giro_raw or 0.0) + (saving_raw or 0.0) + (time_dep_raw or 0.0)
        if (giro_raw is not None or saving_raw is not None or time_dep_raw is not None)
        else None
    )
    loans_raw = _sum_matching(bs, LOAN_KEYS)

    is_bank = (taxonomy_type or "").lower() == "financesharia" or (
        nii_raw is not None and dpk_raw is not None and loans_raw is not None
    )

    total_debt_raw = None if is_bank else _sum_matching(bs, DEBT_LIABILITY_KEYS)

    # Derived profitability inputs
    rev_item_amt = _item_amount(revenue_item)
    revenue_raw = rev_item_amt if rev_item_amt is not None else (nii_raw if is_bank else None)
    gross_profit_raw = _item_amount(gross_profit_item)
    pbt_raw = _item_amount(pbt_item)
    net_income_total_raw = _item_amount(net_income_total_item)
    ni_parent_val = _item_amount(net_income_parent_item)
    net_income_parent_raw = (
        ni_parent_val if ni_parent_val is not None else net_income_total_raw
    )

    op_income_val = _item_amount(op_income_item)
    if op_income_val is not None:
        ebit_raw = op_income_val
    elif pbt_raw is not None and interest_exp_raw is not None:
        ebit_raw = pbt_raw + interest_exp_raw
    else:
        ebit_raw = pbt_raw

    da_raw = _item_amount(da_item)
    ebitda_raw = (
        ebit_raw + da_raw if (ebit_raw is not None and da_raw is not None) else None
    )
    eps_basic_raw = _item_amount(eps_basic_item)

    # Cash flow inputs
    ocf_item = _find_first(
        cf,
        lambda it, k: it.get("account_code") == "cf.operating"
        or k
        in (
            "netcashflowsreceivedfromusedinoperatingactivities",
            "totalnetcashflowsreceivedfromusedinoperatingactivities",
        ),
    )
    ocf_raw = _item_amount(ocf_item)
    capex_raw = _sum_matching(cf, CAPEX_KEYS)
    fcf_raw = (
        ocf_raw - capex_raw if (ocf_raw is not None and capex_raw is not None) else None
    )

    # Ratios
    npm_pct = safe_positive_div(net_income_parent_raw, revenue_raw, 100.0)
    roe_pct = (
        safe_positive_div(net_income_parent_raw * ann_factor, equity_parent_raw, 100.0)
        if net_income_parent_raw is not None
        else None
    )
    roa_pct = (
        safe_positive_div(net_income_total_raw * ann_factor, total_assets_raw, 100.0)
        if net_income_total_raw is not None
        else None
    )
    der = safe_positive_div(total_liab_raw, total_equity_raw)
    current_ratio = safe_positive_div(current_assets_raw, current_liab_raw)

    # Optional diagnostic metrics retained for parity verification (not all stored as columns)
    tax_raw = _item_amount(tax_item)
    eff_tax_rate = (
        min(0.5, max(0.0, -tax_raw / pbt_raw))
        if (pbt_raw is not None and pbt_raw > 0 and tax_raw is not None)
        else None
    )
    nopat_raw = (
        ebit_raw * (1.0 - eff_tax_rate)
        if (ebit_raw is not None and eff_tax_rate is not None)
        else None
    )
    invested_capital = (
        total_equity_raw + total_debt_raw
        if (total_equity_raw is not None and total_debt_raw is not None)
        else None
    )
    _ = (
        safe_positive_div(nopat_raw * ann_factor, invested_capital, 100.0)
        if (nopat_raw is not None and invested_capital is not None)
        else None
    )
    _ = (
        safe_positive_div(current_assets_raw - inventory_raw, current_liab_raw)
        if current_assets_raw is not None
        else None
    )

    casa_pct = (
        safe_positive_div(giro_raw + saving_raw, dpk_raw, 100.0)
        if (is_bank and has_giro_and_saving and dpk_raw is not None)
        else None
    )

    # IDR conversions (no fallback when rate is missing on non-IDR reports)
    if revenue_item is not None and _item_amount(revenue_item) is not None:
        revenue_idr = pick_idr(revenue_item)
    elif is_bank and interest_income_item is not None and interest_exp_item is not None:
        ii_idr = pick_idr(interest_income_item)
        ie_idr = pick_idr(interest_exp_item)
        revenue_idr = ii_idr - ie_idr if (ii_idr is not None and ie_idr is not None) else None
    else:
        revenue_idr = None

    if net_income_parent_item is not None and _item_amount(net_income_parent_item) is not None:
        net_income_parent_idr = pick_idr(net_income_parent_item)
    else:
        net_income_parent_idr = pick_idr(net_income_total_item)

    total_assets_idr = pick_idr(total_assets_item)
    if equity_parent_item is not None and _item_amount(equity_parent_item) is not None:
        total_equity_parent_idr = pick_idr(equity_parent_item)
    else:
        total_equity_parent_idr = pick_idr(total_equity_item)

    return {
        "revenue": _to_dec(revenue_raw),
        "gross_profit": _to_dec(gross_profit_raw),
        "operating_income": _to_dec(ebit_raw),
        "net_income_total": _to_dec(net_income_total_raw),
        "net_income_parent": _to_dec(net_income_parent_raw),
        "ebitda": _to_dec(ebitda_raw),
        "total_assets": _to_dec(total_assets_raw),
        "total_liabilities": _to_dec(total_liab_raw),
        "total_equity_parent": _to_dec(equity_parent_raw),
        "cash_and_equivalents": _to_dec(cash_raw),
        "total_debt": _to_dec(total_debt_raw),
        "operating_cash_flow": _to_dec(ocf_raw),
        "capex": _to_dec(capex_raw),
        "free_cash_flow": _to_dec(fcf_raw),
        "eps_basic": _to_dec(eps_basic_raw),
        "net_interest_income": _to_dec(nii_raw if is_bank else None),
        "total_loans": _to_dec(loans_raw if is_bank else None),
        "total_deposits": _to_dec(dpk_raw if is_bank else None),
        "casa_pct": _to_dec(casa_pct),
        "revenue_idr": _to_dec(revenue_idr),
        "net_income_parent_idr": _to_dec(net_income_parent_idr),
        "total_assets_idr": _to_dec(total_assets_idr),
        "total_equity_parent_idr": _to_dec(total_equity_parent_idr),
        "fx_closing_rate_used": _to_dec(fx_close_f),
        "fx_average_rate_used": _to_dec(fx_avg_f),
        "roe_pct": _to_dec(roe_pct),
        "roa_pct": _to_dec(roa_pct),
        "npm_pct": _to_dec(npm_pct),
        "der": _to_dec(der),
        "current_ratio": _to_dec(current_ratio),
    }
