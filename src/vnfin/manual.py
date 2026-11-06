"""Khoản người dùng tự ghi tay, và khớp chúng với sao kê.

Không liên kết được ngân hàng, nên giữa hai lần tải sao kê người dùng ghi nhanh
khoản chi trong app. Khi sao kê mới về, cùng một khoản có thể xuất hiện hai lần:
một lần do người dùng ghi, một lần trên sao kê. ``reconcile`` tìm những cặp đó,
giữ dòng sao kê (là sự thật) và bỏ dòng ghi tay khỏi thống kê.

Dòng ghi tay vẫn có ích sau khi khớp: nếu dòng sao kê đang "chưa rõ" thì lấy
danh mục người dùng đã chọn khi ghi tay — họ đã nói khoản đó là gì rồi.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

import pandas as pd

from .errors import VnfinError
from .schema import CREDIT, DEBIT, conform
from .taxonomy import INCOME, SPENDING, TRANSFER, UNKNOWN_IN, UNKNOWN_OUT

MANUAL = "MANUAL"
SOURCE_MANUAL = "manual"            # category_source của dòng ghi tay
SOURCE_MANUAL_MATCH = "manual_match"  # dòng sao kê lấy danh mục từ dòng ghi tay đã khớp
MAX_ENTRIES = 5000
_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


class ManualEntryError(VnfinError):
    """Khoản ghi tay không hợp lệ."""


@dataclass(frozen=True)
class ManualEntry:
    id: str
    timestamp: pd.Timestamp
    has_time: bool
    amount: int
    direction: str
    category: str
    note: str
    cash: bool = False      # trả bằng tiền mặt đã rút: trừ dần vào khoản rút tiền mặt (xem ``apply_cash``)


def parse_entries(raw: Iterable[Mapping], taxonomy: pd.DataFrame) -> list[ManualEntry]:
    """Kiểm tra từng khoản ghi tay. Sai ở đâu thì báo rõ khoản nào, sai gì."""
    groups = dict(zip(taxonomy["ma"], taxonomy["nhom"]))
    entries, seen = [], set()
    raw = list(raw)
    if len(raw) > MAX_ENTRIES:
        raise ManualEntryError(f"Tối đa {MAX_ENTRIES} khoản ghi tay")
    for i, e in enumerate(raw, start=1):
        where = f"khoản ghi tay thứ {i}"
        eid = str(e.get("id", ""))
        if not _ID.match(eid) or eid in seen:
            raise ManualEntryError(f"{where}: mã '{eid}' không hợp lệ hoặc bị trùng")
        seen.add(eid)
        try:
            amount = int(e.get("amount"))
        except (TypeError, ValueError):
            raise ManualEntryError(f"{where}: số tiền không phải số") from None
        if amount <= 0:
            raise ManualEntryError(f"{where}: số tiền phải lớn hơn 0")
        direction = e.get("direction")
        if direction not in (DEBIT, CREDIT):
            raise ManualEntryError(f"{where}: chiều tiền phải là debit hoặc credit")
        cat = e.get("category")
        if cat not in groups:
            raise ManualEntryError(f"{where}: danh mục lạ '{cat}'")
        if (direction == DEBIT and groups[cat] == INCOME) or (direction == CREDIT and groups[cat] == SPENDING):
            raise ManualEntryError(f"{where}: danh mục '{cat}' ngược chiều tiền")
        date = str(e.get("date", ""))
        ts = pd.to_datetime(date, format="ISO8601", errors="coerce")
        if pd.isna(ts):
            raise ManualEntryError(f"{where}: ngày '{date}' không đúng dạng YYYY-MM-DD")
        if ts.tzinfo is not None:
            ts = ts.tz_convert(None)
        entries.append(ManualEntry(eid, ts, len(date) > 10, amount, direction, cat,
                                   str(e.get("note") or "")[:200], e.get("cash") is True and direction == DEBIT))
    return entries


def manual_frame(entries: list[ManualEntry], taxonomy: pd.DataFrame) -> pd.DataFrame:
    """Khoản ghi tay → đúng schema chuẩn + ba cột danh mục, như bảng sau ``categorize``."""
    names = dict(zip(taxonomy["ma"], taxonomy["ten"]))
    rows = [{
        "txn_id": f"{MANUAL}:{e.id}",
        "source": MANUAL,
        "ref": e.id,
        "row_no": i,
        "timestamp": e.timestamp,
        "has_time": e.has_time,
        "description": e.note or names.get(e.category, e.category),
        "amount": e.amount,
        "direction": e.direction,
        "signed_amount": -e.amount if e.direction == DEBIT else e.amount,
        "raw_type": "nhập tay",
    } for i, e in enumerate(entries)]
    base = conform(pd.DataFrame(rows)) if rows else conform(pd.DataFrame(columns=["txn_id"]))
    base["transfer_id"] = pd.Series(pd.NA, index=base.index, dtype="string")
    base["transfer_status"] = pd.Series(pd.NA, index=base.index, dtype="string")
    base["category"] = pd.Series([e.category for e in entries], index=base.index, dtype="string")
    base["category_source"] = pd.Series(SOURCE_MANUAL, index=base.index, dtype="string")
    base["category_match"] = pd.Series(pd.NA, index=base.index, dtype="string")
    return base


CASH = "tien_mat"
SOURCE_CASH = "cash"     # phần tiền mặt đã rút mà người dùng đã ghi chi tiết: chỉ là chuyển sang ví tiền mặt


def apply_cash(tx: pd.DataFrame, entries: list[ManualEntry]) -> pd.DataFrame:
    """Phong bì tiền mặt: khoản ghi tay "trả bằng tiền mặt" trừ dần vào các lần rút tiền mặt cùng tháng.

    Rút 2tr rồi ghi tay 500k ăn uống bằng tiền mặt: trước đây đếm 2tr + 500k = 2,5tr (đếm hai lần).
    Giờ lần rút được tách: 500k thành "tự chuyển" (tiền chỉ đổi từ ngân hàng sang ví tiền mặt),
    1,5tr còn lại vẫn là "Rút tiền mặt" = tiền mặt chưa ghi đi đâu. Tổng chi 2tr, đúng như thực tế.
    Ghi tiền mặt nhiều hơn số đã rút trong tháng (tiền mặt có sẵn từ trước) thì phần dư tính chi bình thường.
    """
    cash_ids = {f"{MANUAL}:{e.id}" for e in entries if e.cash}
    if not cash_ids or tx.empty:
        return tx
    df = tx.reset_index(drop=True)
    month = df["timestamp"].dt.to_period("M")
    pool = df.index[df["category"].eq(CASH) & df["direction"].eq(DEBIT) & df["source"].ne(MANUAL)]
    left = {i: int(df.at[i, "amount"]) for i in pool}
    used = dict.fromkeys(pool, 0)
    for j in df.index[df["txn_id"].isin(cash_ids)].sort_values(key=lambda ix: df.loc[ix, "timestamp"]):
        need = int(df.at[j, "amount"])
        for i in sorted((i for i in pool if month[i] == month[j] and left[i] > 0), key=lambda i: df.at[i, "timestamp"]):
            take = min(need, left[i])
            left[i] -= take
            used[i] += take
            need -= take
            if not need:
                break
    extra = []
    for i, u in used.items():
        if not u:
            continue
        if left[i] == 0:                      # cả lần rút đã ghi chi tiết
            df.at[i, "category"], df.at[i, "category_source"] = TRANSFER, SOURCE_CASH
            continue
        part = df.loc[i].copy()               # tách: phần đã ghi chi tiết thành tự chuyển
        part["txn_id"], part["ref"] = f"{part['txn_id']}#tm", f"{part['ref']}#tm"
        part["amount"], part["signed_amount"] = u, -u
        part["category"], part["category_source"] = TRANSFER, SOURCE_CASH
        extra.append(part)
        df.at[i, "amount"], df.at[i, "signed_amount"] = left[i], -left[i]
    return pd.concat([df, pd.DataFrame(extra)], ignore_index=True) if extra else df


def reconcile(statements: pd.DataFrame, manual: pd.DataFrame, max_days: int = 3
              ) -> tuple[pd.DataFrame, pd.DataFrame, list[dict]]:
    """Khớp khoản ghi tay với dòng sao kê cùng chiều, cùng số tiền, gần ngày.

    Ngân hàng thường ghi cùng ngày hoặc muộn hơn vài ngày (quẹt thẻ cuối tuần
    thì thứ Hai mới hạch toán), nên cho phép dòng sao kê muộn hơn tối đa
    ``max_days`` ngày, sớm hơn tối đa 1 ngày. Mỗi dòng chỉ khớp một lần; cặp gần
    ngày nhất được chọn trước. Không khớp với tiền tự chuyển giữa các ví.

    Trả về (sao kê đã cập nhật danh mục, khoản ghi tay còn lại, danh sách cặp khớp).
    """
    if manual.empty or statements.empty:
        return statements, manual, []

    s = statements[statements["category"].ne(TRANSFER)]
    cand = manual[["txn_id", "timestamp", "amount", "direction", "category", "description"]].merge(
        s[["txn_id", "timestamp", "amount", "direction"]], on=["amount", "direction"], suffixes=("_m", "_s"))
    cand["gap"] = (cand["timestamp_s"].dt.normalize() - cand["timestamp_m"].dt.normalize()).dt.days
    cand = cand[cand["gap"].between(-1, max_days)]
    cand = cand.assign(dist=cand["gap"].abs()).sort_values(["dist", "timestamp_m", "timestamp_s"], kind="stable")

    used_m, used_s, matches = set(), set(), []
    for r in cand.itertuples(index=False):
        if r.txn_id_m in used_m or r.txn_id_s in used_s:
            continue
        used_m.add(r.txn_id_m)
        used_s.add(r.txn_id_s)
        matches.append({"manual_id": r.txn_id_m, "txn_id": r.txn_id_s, "days": int(r.gap),
                        "category": r.category, "note": r.description})

    out = statements.copy()
    unknown = {UNKNOWN_OUT, UNKNOWN_IN}
    for m in matches:
        idx = out.index[out["txn_id"] == m["txn_id"]]
        if len(idx) and out.at[idx[0], "category"] in unknown:
            out.loc[idx[0], ["category", "category_source", "category_match"]] = [
                m["category"], SOURCE_MANUAL_MATCH, m["note"]]
    kept = manual[~manual["txn_id"].isin(used_m)]
    return out, kept, matches
