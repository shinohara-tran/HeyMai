"""Phần tính của API, không phụ thuộc FastAPI: máy chủ (``app.py``) và bản demo chạy Python trong trình duyệt
(Pyodide, ``web/src/pyodide.ts``) gọi chung, nên hai bên luôn ra cùng một kết quả.

Đầu vào là file đã đọc vào bộ nhớ (``io.BytesIO`` có ``.name``) và các chuỗi JSON như form của ``/api/analyze``.
Lỗi đầu vào báo bằng ``InputError`` (máy chủ trả 422).
"""

from __future__ import annotations

import io
import json
from datetime import datetime, timezone

import pandas as pd

from vnfin import VnfinError, load_statement, load_statements
from vnfin.categorize import categorize
from vnfin.manual import apply_cash, manual_frame, parse_entries, reconcile
from vnfin.parsers import PARSERS
from vnfin.recurring import detect_recurring
from vnfin.summary import merchant_name, monthly_summary, suggest_keyword
from vnfin.taxonomy import GROUPS, INTERNAL, UNKNOWN_IN, UNKNOWN_OUT, add_category, load_taxonomy
from vnfin.transfers import MatchConfig, apply_transfer_decisions, match_transfers

MAX_RULES = 500
MAX_CUSTOM_CATEGORIES = 30
SOURCE_DISPLAY = {p.source: p.display_name for p in reversed(PARSERS)}   # nhiều parser một nguồn: lấy tên của parser đầu (tên ngân hàng gọn)


class InputError(VnfinError):
    """Đầu vào không hợp lệ (luật riêng, danh mục riêng, khoản ghi tay…)."""


# ------------------------------------------------------------------ chuyển sang JSON

def _iso(ts) -> str | None:
    return None if pd.isna(ts) else pd.Timestamp(ts).isoformat()


def _str(v) -> str | None:
    return None if pd.isna(v) else str(v)


def _taxonomy_json(tax: pd.DataFrame, custom: set[str] = frozenset()) -> list[dict]:
    return [{"code": r.ma, "name": r.ten, "group": r.nhom, "essential": r.thiet_yeu or None,
             "custom": r.ma in custom} for r in tax.itertuples()]


def _needs_teaching(r) -> str | None:
    """Vì sao giao dịch này nên vào hàng chờ "Dạy em một lần".

    ``unknown``: chưa khớp luật nào. ``guess``: chỉ đoán theo loại giao dịch
    (ví dụ "chuyển cho người khác") mà có tên người nhận — chuyển khoản cho cá
    nhân ở Việt Nam thường là trả tiền quán, chỉ người dùng mới biết đó là gì.
    """
    if r.category in (UNKNOWN_OUT, UNKNOWN_IN):
        return "unknown"
    if r.category_source == "type" and pd.notna(r.counterparty):
        return "guess"
    return None


def _transactions_json(tx: pd.DataFrame, recurring: dict[str, str] | None = None) -> list[dict]:
    recurring = recurring or {}
    out = []
    for r in tx.itertuples():
        desc = str(r.description)
        party = _str(r.counterparty)
        teach = _needs_teaching(r)
        out.append({
            "id": r.txn_id,
            "source": r.source,
            "time": _iso(r.timestamp),
            "has_time": bool(r.has_time),
            "description": desc,
            "merchant": merchant_name(desc, party),
            "counterparty": party,
            "counterparty_bank": _str(r.counterparty_bank),
            "amount": int(r.amount),
            "direction": r.direction,
            "category": r.category,
            "category_source": r.category_source,
            "category_match": _str(r.category_match),
            "transfer_id": _str(r.transfer_id),
            "keyword": suggest_keyword(desc, party, r.direction) if teach else None,
            "teach": teach,
            "recurring_id": recurring.get(r.txn_id),
            # số dư sau giao dịch (nguồn có cột số dư): điểm xuất phát của dự báo dòng tiền
            "balance_after": None if pd.isna(r.balance_after) else int(r.balance_after),
        })
    return out


def _transfers_json(pairs: pd.DataFrame, tx: pd.DataFrame, confirmed: set[str] = frozenset()) -> list[dict]:
    has_time = dict(zip(tx["txn_id"], tx["has_time"].astype(bool)))
    return [{
        "id": p.transfer_id,
        "from": p.from_source,
        "to": p.to_source,
        "debit_id": p.debit_txn_id,
        "credit_id": p.credit_txn_id,
        "debit_time": _iso(p.debit_time),
        "credit_time": _iso(p.credit_time),
        "debit_has_time": has_time.get(p.debit_txn_id, False),
        "credit_has_time": has_time.get(p.credit_txn_id, False),
        "sent": int(p.amount_sent),
        "received": int(p.amount_received),
        "fee": int(p.fee),
        "status": p.status,
        "ambiguous": bool(p.ambiguous),
        "evidence": [e.strip() for e in str(p.evidence).split("·") if e.strip()],
        "debit_description": _str(p.debit_description),
        "credit_description": _str(p.credit_description),
        "confirmed": f"{p.debit_txn_id}>{p.credit_txn_id}" in confirmed,
    } for p in pairs.itertuples()]


# ------------------------------------------------------------------ đầu vào

def _parse_rules(raw: str) -> dict[str, str]:
    try:
        rules = json.loads(raw or "{}")
    except json.JSONDecodeError as exc:
        raise InputError(f"Luật riêng không đúng định dạng JSON: {exc.msg}") from exc
    if not isinstance(rules, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in rules.items()):
        raise InputError("Luật riêng phải là một đối tượng {từ khoá: mã danh mục}")
    if len(rules) > MAX_RULES:
        raise InputError(f"Tối đa {MAX_RULES} luật riêng")
    return {k.strip(): v.strip() for k, v in rules.items() if k.strip()}


def _parse_json(raw: str, what: str, default):
    try:
        return json.loads(raw) if raw and raw.strip() else default
    except json.JSONDecodeError as exc:
        raise InputError(f"{what} không đúng định dạng JSON: {exc.msg}") from exc


def _apply_custom_categories(tax: pd.DataFrame, raw: str) -> tuple[pd.DataFrame, set[str]]:
    """Danh mục người dùng tự thêm (chỉ vào nhóm có sẵn, không tạo nhóm mới)."""
    items = _parse_json(raw, "Danh mục riêng", [])
    if not isinstance(items, list) or len(items) > MAX_CUSTOM_CATEGORIES:
        raise InputError(f"Danh mục riêng phải là danh sách, tối đa {MAX_CUSTOM_CATEGORIES} mục")
    custom = set()
    for it in items:
        if not isinstance(it, dict):
            raise InputError("Mỗi danh mục riêng phải có code, name, group")
        group = it.get("group")
        if group not in GROUPS or group == INTERNAL:
            raise InputError(f"Danh mục '{it.get('name')}' phải thuộc nhóm chi tiêu, tích luỹ hoặc tiền vào")
        try:
            tax = add_category(tax, str(it.get("code", "")), str(it.get("name", ""))[:40], group,
                               "khong" if group == "chi_tieu" else "")
        except VnfinError as exc:
            raise InputError(f"Danh mục riêng '{it.get('name')}': {exc}") from exc
        custom.add(it["code"])
    return tax, custom


def _parse_decisions(raw: str) -> tuple[set[str], set[str]]:
    d = _parse_json(raw, "Quyết định về cặp tự chuyển", {})
    if not isinstance(d, dict):
        raise InputError("Quyết định về cặp tự chuyển phải là {confirm: [...], reject: [...]}")
    return {str(k) for k in d.get("confirm", [])}, {str(k) for k in d.get("reject", [])}


def _parse_owners(raw: str) -> tuple[str, ...]:
    return tuple(n.strip() for n in raw.replace("\n", ",").split(",") if n.strip())


def inspect_files(buffers: list) -> list[dict]:
    """Đọc thử từng file: của ngân hàng nào, bao nhiêu giao dịch, từ ngày nào tới ngày nào."""
    out = []
    for buf in buffers:
        try:
            df, rep = load_statement(buf)
        except VnfinError as exc:
            out.append({"name": buf.name, "ok": False, "error": str(exc)})
            continue
        except Exception as exc:  # file hỏng, không phải định dạng nào
            out.append({"name": buf.name, "ok": False, "error": f"Không đọc được file ({type(exc).__name__})"})
            continue
        out.append({
            "name": buf.name, "ok": True, "source": rep.source,
            "source_name": SOURCE_DISPLAY.get(rep.source, rep.source),
            "transactions": rep.transactions,
            "from": None if df.empty else df["timestamp"].min().strftime("%Y-%m-%d"),
            "to": None if df.empty else df["timestamp"].max().strftime("%Y-%m-%d"),
        })
    return out


def analyze_files(inputs: list, *, mode: str, owners: tuple[str, ...], user_rules: str = "{}", manual_entries: str = "[]",
                  custom_categories: str = "[]", transfer_decisions: str = "{}") -> dict:
    """Toàn bộ phân tích của ``/api/analyze``. ``mode``: "sample" | "upload" | "plan"."""
    rules = _parse_rules(user_rules)
    tax, custom = _apply_custom_categories(load_taxonomy(), custom_categories)
    confirm, reject = _parse_decisions(transfer_decisions)
    raw_entries = _parse_json(manual_entries, "Khoản ghi tay", [])
    if not isinstance(raw_entries, list):
        raise InputError("Khoản ghi tay phải là một danh sách")

    entries = parse_entries(raw_entries, tax)
    loaded = load_statements(inputs)
    matched = apply_transfer_decisions(
        match_transfers(loaded.transactions, MatchConfig(owner_names=owners)), confirm, reject)
    statements = categorize(matched.transactions, taxonomy=tax, user_rules=rules, owner_names=owners)
    # khoản trả bằng tiền mặt không bao giờ có trên sao kê: không đem đi khớp (kẻo khớp nhầm chính lần rút)
    mf = manual_frame(entries, tax)
    is_cash = mf["txn_id"].isin({f"MANUAL:{e.id}" for e in entries if e.cash})
    statements, kept_manual, manual_matches = reconcile(statements, mf[~is_cash])
    kept_manual = pd.concat([kept_manual, mf[is_cash]], ignore_index=True)
    tx = pd.concat([statements, kept_manual], ignore_index=True) if len(kept_manual) else statements
    tx = apply_cash(tx, entries)
    tx = tx.sort_values(["timestamp", "source", "row_no"], kind="stable").reset_index(drop=True)
    recurring = detect_recurring(tx, tax)

    return {
        "meta": {
            "mode": mode,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "owner_names": list(owners),
            "rules_applied": len(rules),
            "files": [{"name": f.name, "source": f.source, "rows_read": f.rows_read,
                       "rows_skipped": f.rows_skipped, "duplicates_removed": f.duplicates_removed,
                       "transactions": f.transactions} for f in loaded.files],
            "cross_file_duplicates": loaded.cross_file_duplicates,
            "manual_entries": len(entries),
            "manual_matches": manual_matches,
        },
        "taxonomy": _taxonomy_json(tax, custom),
        "transactions": _transactions_json(tx, recurring.membership),
        "transfers": _transfers_json(matched.pairs, tx, confirm),
        "months": monthly_summary(tx, tax),
        "recurring": [{k: v for k, v in s.to_dict().items() if k != "txn_ids"} for s in recurring.series],
    }


# ------------------------------------------------------------------ lối vào cho Pyodide (bản demo trên trình duyệt)

def _buffers(files) -> list[io.BytesIO]:
    out = []
    for name, data in files:
        buf = io.BytesIO(bytes(data))
        buf.name = name
        out.append(buf)
    return out


def analyze_json(files, form: dict) -> str:
    """File (tên, nội dung) + form như ``/api/analyze`` → chuỗi JSON. Lỗi đọc file / đầu vào trả ``{"error": …}``
    (như máy chủ trả 422); lỗi không lường trước thì để nổ ra cho trình duyệt ghi vào console."""
    buffers = _buffers(files)
    try:
        return _analyze_json(buffers, form)
    except VnfinError as exc:
        return json.dumps({"error": str(exc)}, ensure_ascii=False)


def _analyze_json(buffers, form: dict) -> str:
    return json.dumps(analyze_files(
        buffers, mode="upload" if buffers else "plan", owners=_parse_owners(form.get("owner_names", "")),
        user_rules=form.get("user_rules", "{}"), manual_entries=form.get("manual_entries", "[]"),
        custom_categories=form.get("custom_categories", "[]"), transfer_decisions=form.get("transfer_decisions", "{}"),
    ), ensure_ascii=False)


def inspect_json(files) -> str:
    return json.dumps(inspect_files(_buffers(files)), ensure_ascii=False)
