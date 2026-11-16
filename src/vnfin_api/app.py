"""API web cho vnfin.

Nguyên tắc: **không lưu gì cả**. File sao kê được đọc trong bộ nhớ, xử lý xong
trả kết quả rồi bỏ. Cài đặt và luật riêng của người dùng nằm ở trình duyệt của
họ và được gửi kèm mỗi lần phân tích.

    POST /api/analyze    file sao kê (hoặc sample=true, hoặc chỉ khoản ghi tay) + luật riêng + danh mục riêng
                         + quyết định về cặp tự chuyển → giao dịch, cặp tự chuyển, số liệu tháng,
                         khoản định kỳ (kèm đổi giá)
    POST /api/inspect    nhận diện từng file: của ngân hàng nào, bao nhiêu giao dịch, từ ngày nào tới ngày nào
    GET  /api/taxonomy   danh mục
    GET  /api/health

Nếu đã build giao diện (``web/dist``), app phục vụ luôn giao diện ở ``/``.
"""

from __future__ import annotations

import io
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from vnfin import VnfinError, load_statement, load_statements
from vnfin.categorize import categorize
from vnfin.manual import apply_cash, manual_frame, parse_entries, reconcile
from vnfin.parsers import PARSERS
from vnfin.recurring import detect_recurring
from vnfin.summary import merchant_name, monthly_summary, suggest_keyword
from vnfin.taxonomy import GROUPS, INTERNAL, UNKNOWN_IN, UNKNOWN_OUT, add_category, load_taxonomy
from vnfin.transfers import MatchConfig, apply_transfer_decisions, match_transfers

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = Path(os.environ.get("VNFIN_SAMPLES", ROOT / "data" / "samples"))
WEB_DIST = Path(os.environ.get("VNFIN_WEB_DIST", ROOT / "web" / "dist"))
# Ảnh linh vật đọc thẳng từ thư mục nguồn: thay ảnh không cần build lại giao diện.
MASCOT_DIR = Path(os.environ.get("VNFIN_MASCOT_DIR", ROOT / "web" / "public" / "mascot"))
SAMPLE_OWNER = "NGUYEN MINH AN"      # chủ tài khoản trong dữ liệu mô phỏng (người giả định)

MAX_FILES = 12
MAX_BYTES = 5 * 1024 * 1024          # mỗi file
MAX_RULES = 500
MAX_CUSTOM_CATEGORIES = 30
SOURCE_DISPLAY = {p.source: p.display_name for p in reversed(PARSERS)}   # nhiều parser một nguồn: lấy tên của parser đầu (tên ngân hàng gọn)

app = FastAPI(title="vnfin", version="0.2.0", docs_url="/api/docs", openapi_url="/api/openapi.json")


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
        raise HTTPException(422, f"Luật riêng không đúng định dạng JSON: {exc.msg}") from exc
    if not isinstance(rules, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in rules.items()):
        raise HTTPException(422, "Luật riêng phải là một đối tượng {từ khoá: mã danh mục}")
    if len(rules) > MAX_RULES:
        raise HTTPException(422, f"Tối đa {MAX_RULES} luật riêng")
    return {k.strip(): v.strip() for k, v in rules.items() if k.strip()}


def _parse_json(raw: str, what: str, default):
    try:
        return json.loads(raw) if raw and raw.strip() else default
    except json.JSONDecodeError as exc:
        raise HTTPException(422, f"{what} không đúng định dạng JSON: {exc.msg}") from exc


def _apply_custom_categories(tax: pd.DataFrame, raw: str) -> tuple[pd.DataFrame, set[str]]:
    """Danh mục người dùng tự thêm (chỉ vào nhóm có sẵn, không tạo nhóm mới)."""
    items = _parse_json(raw, "Danh mục riêng", [])
    if not isinstance(items, list) or len(items) > MAX_CUSTOM_CATEGORIES:
        raise HTTPException(422, f"Danh mục riêng phải là danh sách, tối đa {MAX_CUSTOM_CATEGORIES} mục")
    custom = set()
    for it in items:
        if not isinstance(it, dict):
            raise HTTPException(422, "Mỗi danh mục riêng phải có code, name, group")
        group = it.get("group")
        if group not in GROUPS or group == INTERNAL:
            raise HTTPException(422, f"Danh mục '{it.get('name')}' phải thuộc nhóm chi tiêu, tích luỹ hoặc tiền vào")
        try:
            tax = add_category(tax, str(it.get("code", "")), str(it.get("name", ""))[:40], group,
                               "khong" if group == "chi_tieu" else "")
        except VnfinError as exc:
            raise HTTPException(422, f"Danh mục riêng '{it.get('name')}': {exc}") from exc
        custom.add(it["code"])
    return tax, custom


def _parse_decisions(raw: str) -> tuple[set[str], set[str]]:
    d = _parse_json(raw, "Quyết định về cặp tự chuyển", {})
    if not isinstance(d, dict):
        raise HTTPException(422, "Quyết định về cặp tự chuyển phải là {confirm: [...], reject: [...]}")
    return {str(k) for k in d.get("confirm", [])}, {str(k) for k in d.get("reject", [])}


def _parse_owners(raw: str) -> tuple[str, ...]:
    return tuple(n.strip() for n in raw.replace("\n", ",").split(",") if n.strip())


async def _read_uploads(files: list[UploadFile]) -> list[io.BytesIO]:
    if len(files) > MAX_FILES:
        raise HTTPException(422, f"Tối đa {MAX_FILES} file một lần")
    buffers = []
    for f in files:
        data = await f.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, f"File {f.filename} lớn hơn {MAX_BYTES // (1024 * 1024)} MB")
        buf = io.BytesIO(data)
        buf.name = f.filename or "sao-ke.csv"
        buffers.append(buf)
    return buffers


def _sample_files() -> list[Path]:
    files = sorted(p for p in SAMPLES.glob("*.csv") if not p.name.startswith("_") and p.name != "user_rules.csv")
    if not files:
        raise HTTPException(503, "Máy chủ chưa có dữ liệu mẫu")
    return files


# ------------------------------------------------------------------ endpoint

@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/taxonomy")
def taxonomy() -> list[dict]:
    return _taxonomy_json(load_taxonomy())


@app.post("/api/inspect")
async def inspect(files: list[UploadFile] = File(default=[])) -> list[dict]:
    """Đọc thử từng file để người dùng thấy em nhận ra file nào, trước khi phân tích."""
    out = []
    for buf in await _read_uploads(files):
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


@app.post("/api/analyze")
async def analyze(
    files: list[UploadFile] = File(default=[]),
    sample: bool = Form(False),
    owner_names: str = Form(""),
    user_rules: str = Form("{}"),
    manual_entries: str = Form("[]"),
    custom_categories: str = Form("[]"),
    transfer_decisions: str = Form("{}"),
    plan_only: bool = Form(False),
) -> dict:
    rules = _parse_rules(user_rules)
    owners = _parse_owners(owner_names)
    tax, custom = _apply_custom_categories(load_taxonomy(), custom_categories)
    confirm, reject = _parse_decisions(transfer_decisions)
    raw_entries = _parse_json(manual_entries, "Khoản ghi tay", [])
    if not isinstance(raw_entries, list):
        raise HTTPException(422, "Khoản ghi tay phải là một danh sách")

    if sample:
        inputs, owners = _sample_files(), owners or (SAMPLE_OWNER,)
    elif files:
        inputs = await _read_uploads(files)
    elif plan_only or raw_entries:
        inputs = []          # chỉ có kế hoạch và khoản ghi tay, chưa có sao kê
    else:
        raise HTTPException(422, "Chưa có file sao kê nào")

    try:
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
    except VnfinError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:   # lỗi không lường trước: chi tiết chỉ in ở terminal, không gửi ra trình duyệt
        import traceback
        traceback.print_exc()
        raise HTTPException(500, "Em gặp lỗi không lường trước khi đọc file. "
                                 "Chi tiết lỗi đã ghi ở cửa sổ chạy máy chủ (terminal).") from exc

    return {
        "meta": {
            "mode": "sample" if sample else ("upload" if inputs else "plan"),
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


# ------------------------------------------------------------------ giao diện đã build

@app.get("/mascot/{name}", include_in_schema=False)
def mascot(name: str):
    """Ảnh linh vật: ưu tiên web/public/mascot/ (nơi người dùng thả ảnh mới), rồi mới tới bản build.

    Hỏi <tên>.png mà chỉ có <tên>.webp thì trả luôn bản .webp, để trình duyệt khỏi báo lỗi 404
    cho từng tư thế chưa có ảnh mới. Không có cả hai thì trả 404 thật (không trả trang chủ).
    Không cho trình duyệt nhớ lâu, để thay ảnh xong tải lại trang là thấy.
    """
    names = [name] + ([name[:-4] + ".webp"] if name.lower().endswith(".png") else [])
    for candidate in names:
        for folder in (MASCOT_DIR, WEB_DIST / "mascot"):
            target = (folder / candidate).resolve()
            if folder.is_dir() and target.is_file() and folder.resolve() in target.parents:
                return FileResponse(target, headers={"Cache-Control": "no-cache"})
    raise HTTPException(404, "Không có ảnh này")


if WEB_DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Không có đường dẫn này")
        target = (WEB_DIST / path).resolve()
        if path and target.is_file() and WEB_DIST.resolve() in target.parents:
            return FileResponse(target)
        return FileResponse(WEB_DIST / "index.html")
