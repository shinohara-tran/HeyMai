"""Nhận diện tiền chuyển giữa các tài khoản của chính người dùng.

Vấn đề
------
Người dùng chuyển 1.500.000đ từ Vietcombank sang ví MoMo. Tiền không đi đâu cả,
vẫn là tiền của họ. Nhưng sao kê Vietcombank ghi một khoản chi, MoMo ghi một
khoản thu. Gộp hai nguồn mà không xử lý thì chi tiêu bị đếm hai lần: một lần lúc
nạp ví, một lần lúc tiêu tiền trong ví.

Cách làm
--------
1. **Sinh ứng viên.** Mọi cặp (khoản ra ở nguồn A, khoản vào ở nguồn B ≠ A) thoả
   điều kiện cứng: bên nhận nhận đủ hoặc ít hơn tối đa một mức phí, và ghi cùng
   ngày hoặc muộn hơn tối đa ``max_day_gap`` ngày. Nếu cả hai bên đều có giờ thì
   dùng cửa sổ phút thay cho ngày.
2. **Loại ứng viên mâu thuẫn.** Mô tả bên chuyển nhắc tới MoMo mà bên nhận lại là
   Techcombank thì không thể là một cặp. Khoản hoàn tiền không bao giờ là bên nhận.
3. **Chấm điểm bằng chứng.** Cộng điểm cho từng tín hiệu và ghi lại lý do bằng lời,
   để người dùng (và người phỏng vấn) thấy vì sao hai giao dịch được ghép.
4. **Ghép tối ưu, hai tầng.** Mỗi giao dịch chỉ thuộc tối đa một cặp. Ghép các cặp
   có bằng chứng văn bản trước (tầng ``auto``), rồi mới ghép các cặp chỉ khớp tiền
   và ngày (tầng ``review``). Mỗi tầng giải bài toán ghép cặp hai phía có trọng số
   lớn nhất bằng thuật toán Hungarian.

Cặp ``auto`` bị loại khỏi thống kê thu chi. Cặp ``review`` vẫn được tính là chi
tiêu cho tới khi người dùng xác nhận: khi không chắc thì không tự ý xoá tiền.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import NamedTuple

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

from .schema import CREDIT, DEBIT
from .text import has_phrase, normalize_text

AUTO = "auto"       # có bằng chứng văn bản: tự động loại khỏi thống kê thu chi
REVIEW = "review"   # chỉ khớp tiền và thời gian: gợi ý, chờ người dùng xác nhận

#: Cách một nguồn được nhắc tới trong mô tả giao dịch (đã chuẩn hoá).
SOURCE_ALIASES: dict[str, tuple[str, ...]] = {
    "VCB": ("VIETCOMBANK", "VCB"),
    "TCB": ("TECHCOMBANK", "TCB"),
    "MOMO": ("MOMO",),
    "MB": ("MBBANK", "MB BANK", "MB"),
    "BIDV": ("BIDV", "DAU TU VA PHAT TRIEN"),
}
SOURCE_NAMES = {"VCB": "Vietcombank", "TCB": "Techcombank", "MOMO": "MoMo", "MB": "MB Bank", "BIDV": "BIDV"}
REFUND_MARKERS = ("HOAN TIEN",)

#: Điểm cho từng tín hiệu. Chỉ dùng để XẾP HẠNG ứng viên khi ghép;
#: tầng auto/review quyết định bằng việc có bằng chứng văn bản hay không,
#: không bằng một ngưỡng điểm.
POINTS = {
    "amount_exact": 4,   # số tiền hai bên bằng nhau
    "amount_fee": 3,     # bên nhận ít hơn, trong mức phí
    "close_time": 3,     # cả hai bên có giờ và gần nhau      (bằng chứng mạnh)
    "same_day": 2,
    "next_day": 1,
    "source_named": 3,   # mô tả nhắc tên nguồn bên kia        (bằng chứng mạnh)
    "owner_named": 2,    # mô tả có tên chủ tài khoản          (bằng chứng mạnh)
}
#: Đồng hồ của hai tổ chức không đồng bộ tuyệt đối: cho bên nhận ghi sớm hơn vài phút.
CLOCK_SKEW_MINUTES = 5

CANDIDATE_COLUMNS = [
    "debit_txn_id", "credit_txn_id", "from_source", "to_source",
    "debit_time", "credit_time", "amount_sent", "amount_received", "fee",
    "day_gap", "minutes", "score", "status", "evidence",
    "debit_description", "credit_description",
]


@dataclass(frozen=True)
class MatchConfig:
    owner_names: tuple[str, ...] = ()   # tên chủ tài khoản, người dùng nhập một lần khi cài đặt
    max_fee: int = 11_000               # chênh lệch tối đa giữa tiền chuyển và tiền nhận
    max_day_gap: int = 1                # bên nhận được ghi muộn hơn tối đa bao nhiêu ngày
    time_window_minutes: int = 60       # khi cả hai bên có giờ
    use_source_keywords: bool = True
    assignment: str = "optimal"         # "optimal" (Hungarian) hoặc "greedy" (để so sánh)


@dataclass(frozen=True)
class MatchResult:
    transactions: pd.DataFrame   # bảng giao dịch + cột transfer_id, transfer_status
    pairs: pd.DataFrame          # các cặp được chọn, kèm lý do
    candidates: pd.DataFrame     # mọi ứng viên hợp lệ, kể cả không được chọn
    config: MatchConfig

    def summary(self) -> str:
        auto = int((self.pairs["status"] == AUTO).sum())
        review = int((self.pairs["status"] == REVIEW).sum())
        ambiguous = int(self.pairs["ambiguous"].sum())
        return (f"Ứng viên hợp lệ: {len(self.candidates)} · Ghép tự động: {auto} cặp · "
                f"Cần xác nhận: {review} cặp · Mơ hồ (hoà điểm): {ambiguous} cặp")


class _Scored(NamedTuple):
    score: int
    status: str
    evidence: str


# ------------------------------------------------------------------ tiện ích

def _vnd(n: int) -> str:
    return f"{int(n):,}".replace(",", ".") + "đ"


def _sources_named(normalized: str) -> set[str]:
    return {src for src, aliases in SOURCE_ALIASES.items()
            if any(has_phrase(normalized, a) for a in aliases)}


def _compact(normalized: str) -> str:
    return normalized.replace(" ", "")


def _owner_named(text: str, party: str, owners: list[str]) -> bool:
    """Giao dịch có ghi tên chủ tài khoản ở phía bên kia không.

    Sao kê có cột người nhận / người chuyển (MB) thì CHỈ tin cột đó: mô tả của
    MB tự chèn tên người gửi ("NGUYEN MINH AN chuyen tien"), nên khoản nào anh
    chuyển đi cũng có tên anh trong mô tả, kể cả khi trả tiền cho người khác.
    So khớp bỏ dấu cách vì MB ngắt dòng cứng giữa từ ("TRAN MINH HOA NG").
    """
    if party:
        return any(_compact(o) in _compact(party) for o in owners)
    return any(has_phrase(text, o) for o in owners)


def _is_refund(normalized: str) -> bool:
    return any(has_phrase(normalized, m) for m in REFUND_MARKERS)


# ------------------------------------------------------------- 1-3. ứng viên

def _score(row, owners: list[str], config: MatchConfig) -> _Scored | None:
    """Chấm một ứng viên. Trả về None nếu hai bên mâu thuẫn nhau."""
    score, strong, reasons = 0, 0, []

    if row.fee == 0:
        score += POINTS["amount_exact"]
        reasons.append("khớp số tiền")
    else:
        score += POINTS["amount_fee"]
        reasons.append(f"bên nhận ít hơn {_vnd(row.fee)}, trong mức phí")

    if pd.notna(row.minutes):
        score += POINTS["close_time"]
        strong += 1
        reasons.append(f"cách nhau {abs(round(row.minutes))} phút")
    elif row.day_gap == 0:
        score += POINTS["same_day"]
        reasons.append("cùng ngày")
    else:
        score += POINTS["next_day"]
        reasons.append(f"bên nhận ghi sau {row.day_gap} ngày")

    if config.use_source_keywords:
        # Nguồn được nhắc tới, trừ chính nguồn đang ghi giao dịch đó.
        named_by_sender = _sources_named(row.norm_d) - {row.source_d}
        named_by_receiver = _sources_named(row.norm_c) - {row.source_c}
        if named_by_sender and row.source_c not in named_by_sender:
            return None          # "NAP VI MOMO" nhưng bên nhận là Techcombank
        if named_by_receiver and row.source_d not in named_by_receiver:
            return None          # "Nạp tiền từ Vietcombank" nhưng bên chuyển là Techcombank
        if row.source_c in named_by_sender:
            score += POINTS["source_named"]
            strong += 1
            reasons.append(f"bên chuyển nhắc tới {SOURCE_NAMES[row.source_c]}")
        if row.source_d in named_by_receiver:
            score += POINTS["source_named"]
            strong += 1
            reasons.append(f"bên nhận nhắc tới {SOURCE_NAMES[row.source_d]}")

    for side, text, party in (("bên chuyển", row.norm_d, row.party_d), ("bên nhận", row.norm_c, row.party_c)):
        if _owner_named(text, party, owners):
            score += POINTS["owner_named"]
            strong += 1
            reasons.append(f"{side} ghi tên chủ tài khoản")

    return _Scored(score, AUTO if strong else REVIEW, " · ".join(reasons))


def build_candidates(tx: pd.DataFrame, config: MatchConfig = MatchConfig()) -> pd.DataFrame:
    """Mọi cặp (khoản ra, khoản vào) có thể là tiền tự chuyển, đã chấm điểm."""
    t = tx[["txn_id", "source", "direction", "timestamp", "has_time", "amount", "description"]].copy()
    party = tx["counterparty"] if "counterparty" in tx.columns else pd.Series(pd.NA, index=tx.index)
    bank = tx["counterparty_bank"] if "counterparty_bank" in tx.columns else pd.Series(pd.NA, index=tx.index)
    t["party"] = party.fillna("").astype(str).map(normalize_text)
    # Ngân hàng đối tác (nếu sao kê có ghi) là một cách "nhắc tới nguồn bên kia".
    t["norm"] = (t["description"].astype(str) + " " + bank.fillna("").astype(str)).map(normalize_text)
    t["day"] = t["timestamp"].dt.normalize()

    debits = t[t["direction"] == DEBIT].drop(columns="direction")
    credits = t[(t["direction"] == CREDIT) & ~t["norm"].map(_is_refund)].drop(columns="direction")

    # Khoá ngày: khoản vào ghi cùng ngày hoặc muộn hơn tối đa max_day_gap ngày.
    pieces = [
        debits.merge(credits.assign(day=credits["day"] - pd.Timedelta(days=gap), day_gap=gap),
                     on="day", suffixes=("_d", "_c"))
        for gap in range(config.max_day_gap + 1)
    ]
    cand = pd.concat(pieces, ignore_index=True)
    if cand.empty:
        return pd.DataFrame(columns=CANDIDATE_COLUMNS)

    cand = cand[cand["source_d"] != cand["source_c"]]
    fee = cand["amount_d"] - cand["amount_c"]
    cand = cand[(fee >= 0) & (fee <= config.max_fee)].copy()
    cand["fee"] = (cand["amount_d"] - cand["amount_c"]).astype(int)

    # Cả hai bên có giờ thì yêu cầu gần nhau theo phút; không thì chỉ xét theo ngày.
    both_timed = (cand["has_time_d"] & cand["has_time_c"]).astype(bool)
    minutes = (cand["timestamp_c"] - cand["timestamp_d"]).dt.total_seconds() / 60
    in_window = minutes.between(-CLOCK_SKEW_MINUTES, config.time_window_minutes)
    cand["minutes"] = minutes.where(both_timed)
    cand = cand[~both_timed | in_window]

    owners = [normalize_text(n) for n in config.owner_names if n.strip()]
    scored = [_score(r, owners, config) for r in cand.itertuples(index=False)]
    # Mặt nạ phải là Series cùng index: một list rỗng [] sẽ bị pandas hiểu là
    # "chọn 0 CỘT" thay vì "lọc 0 DÒNG", và mọi cột biến mất.
    keep = pd.Series([s is not None for s in scored], index=cand.index, dtype=bool)
    cand = cand.loc[keep].copy()
    if cand.empty:
        return pd.DataFrame(columns=CANDIDATE_COLUMNS)
    scored = [s for s in scored if s is not None]
    cand["score"] = [s.score for s in scored]
    cand["status"] = [s.status for s in scored]
    cand["evidence"] = [s.evidence for s in scored]

    cand = cand.rename(columns={
        "txn_id_d": "debit_txn_id", "txn_id_c": "credit_txn_id",
        "source_d": "from_source", "source_c": "to_source",
        "timestamp_d": "debit_time", "timestamp_c": "credit_time",
        "amount_d": "amount_sent", "amount_c": "amount_received",
        "description_d": "debit_description", "description_c": "credit_description",
    })
    return cand[CANDIDATE_COLUMNS].reset_index(drop=True)


# ------------------------------------------------------------------- 4. ghép

def _assign(edges: pd.DataFrame, method: str) -> pd.DataFrame:
    """Chọn tập cặp sao cho mỗi giao dịch thuộc tối đa một cặp.

    ``optimal``: tổng điểm lớn nhất trên toàn bộ (bài toán ghép cặp hai phía có
    trọng số, giải bằng Hungarian). ``greedy``: lần lượt lấy cặp điểm cao nhất
    còn trống — đơn giản, nhưng có thể chiếm mất chỗ của cặp đúng.
    """
    if edges.empty:
        return edges

    if method == "greedy":
        used_d, used_c, picks = set(), set(), []
        order = edges.sort_values(["score", "debit_txn_id", "credit_txn_id"],
                                  ascending=[False, True, True])
        for idx, d, c in zip(order.index, order["debit_txn_id"], order["credit_txn_id"]):
            if d not in used_d and c not in used_c:
                picks.append(idx)
                used_d.add(d)
                used_c.add(c)
        return edges.loc[picks]

    if method != "optimal":
        raise ValueError(f"assignment phải là 'optimal' hoặc 'greedy', nhận {method!r}")

    d_ids = {v: i for i, v in enumerate(edges["debit_txn_id"].unique())}
    c_ids = {v: i for i, v in enumerate(edges["credit_txn_id"].unique())}
    # Chi phí = -điểm; ô không phải ứng viên để 0 nên không bao giờ được ưu tiên
    # hơn một ứng viên thật (điểm luôn dương).
    cost = np.zeros((len(d_ids), len(c_ids)))
    edge_at = np.full(cost.shape, -1, dtype=int)
    for idx, d, c, s in zip(edges.index, edges["debit_txn_id"], edges["credit_txn_id"], edges["score"]):
        cost[d_ids[d], c_ids[c]] = -s
        edge_at[d_ids[d], c_ids[c]] = idx
    rows, cols = linear_sum_assignment(cost)
    picks = [edge_at[r, c] for r, c in zip(rows, cols) if edge_at[r, c] >= 0]
    return edges.loc[picks]


def _flag_ties(chosen: pd.DataFrame, pool: pd.DataFrame) -> pd.DataFrame:
    """Đánh dấu cặp được chọn giữa nhiều ứng viên NGANG ĐIỂM.

    Hoà điểm nghĩa là dữ liệu không đủ để phân biệt, và lựa chọn khi đó chỉ
    phụ thuộc vào thứ tự dòng — tức là ăn may. Thà nói thẳng là mơ hồ để
    người dùng chọn, còn hơn chọn bừa rồi trình bày như thể chắc chắn.
    """
    flags = []
    for d, c, s in zip(chosen["debit_txn_id"], chosen["credit_txn_id"], chosen["score"]):
        # Ứng viên chung đúng MỘT đầu với cặp được chọn (XOR loại chính cặp đó) và cùng điểm.
        rival = ((pool["debit_txn_id"] == d) ^ (pool["credit_txn_id"] == c)) & (pool["score"] == s)
        flags.append(bool(rival.any()))
    return chosen.assign(ambiguous=pd.Series(flags, index=chosen.index, dtype=bool))


def match_transfers(tx: pd.DataFrame, config: MatchConfig = MatchConfig()) -> MatchResult:
    """Tìm các cặp tiền tự chuyển và gắn nhãn vào bảng giao dịch."""
    cand = build_candidates(tx, config)

    # Tầng 1: cặp có bằng chứng văn bản được ghép trước, không bị cặp yếu tranh chỗ.
    auto_pool = cand[cand["status"] == AUTO]
    chosen_auto = _flag_ties(_assign(auto_pool, config.assignment), auto_pool)
    used = set(chosen_auto["debit_txn_id"]) | set(chosen_auto["credit_txn_id"])

    # Tầng 2: trong những giao dịch còn lại, ghép các cặp chỉ khớp tiền và thời gian.
    review_pool = cand[(cand["status"] == REVIEW)
                       & ~cand["debit_txn_id"].isin(used) & ~cand["credit_txn_id"].isin(used)]
    chosen_review = _flag_ties(_assign(review_pool, config.assignment), review_pool)

    pairs = pd.concat([chosen_auto, chosen_review])
    if not pairs.empty:
        pairs = pairs.sort_values(["debit_time", "debit_txn_id"], kind="stable")
    pairs = pairs.reset_index(drop=True)
    pairs.insert(0, "transfer_id", [f"T{i:03d}" for i in range(1, len(pairs) + 1)])

    return MatchResult(_label(tx, pairs), pairs, cand, config)


def _label(tx: pd.DataFrame, pairs: pd.DataFrame) -> pd.DataFrame:
    """Ghi mã cặp và tầng (auto / review) vào từng giao dịch thuộc một cặp."""
    out = tx.copy()
    ids = {**dict(zip(pairs["debit_txn_id"], pairs["transfer_id"])),
           **dict(zip(pairs["credit_txn_id"], pairs["transfer_id"]))}
    status = {**dict(zip(pairs["debit_txn_id"], pairs["status"])),
              **dict(zip(pairs["credit_txn_id"], pairs["status"]))}
    out["transfer_id"] = out["txn_id"].map(ids).astype("string")
    out["transfer_status"] = out["txn_id"].map(status).astype("string")
    return out


def pair_key(debit_id: str, credit_id: str) -> str:
    return f"{debit_id}>{credit_id}"


def apply_transfer_decisions(result: MatchResult, confirm: set[str], reject: set[str]) -> MatchResult:
    """Áp quyết định của người dùng lên các cặp: "Đúng, anh tự chuyển" / "Không phải".

    Khoá của một cặp là ``pair_key(mã khoản ra, mã khoản vào)``. Cặp được xác nhận
    lên tầng auto (bị loại khỏi thu chi); cặp bị từ chối bị bỏ, hai giao dịch
    quay về là giao dịch thường và được phân loại như mọi khoản khác.
    """
    pairs = result.pairs
    if pairs.empty or not (confirm or reject):
        return result
    pairs = pairs.copy()
    keys = pairs["debit_txn_id"].astype(str) + ">" + pairs["credit_txn_id"].astype(str)
    pairs = pairs[~keys.isin(reject)].copy()
    keys = keys[pairs.index]
    confirmed = keys.isin(confirm)
    pairs.loc[confirmed, "status"] = AUTO
    pairs.loc[confirmed, "evidence"] = pairs.loc[confirmed, "evidence"].astype(str) + " · anh đã xác nhận"
    pairs = pairs.reset_index(drop=True)
    return MatchResult(_label(result.transactions.drop(columns=["transfer_id", "transfer_status"]), pairs),
                       pairs, result.candidates, result.config)


# ------------------------------------------------------------- ảnh hưởng tới thu chi

@dataclass(frozen=True)
class FlowTotals:
    gross_out: int       # cộng thẳng mọi khoản tiền ra
    gross_in: int        # cộng thẳng mọi khoản tiền vào
    transfer_out: int    # phần tiền ra là tự chuyển (tầng auto)
    transfer_in: int

    @property
    def net_out(self) -> int:
        return self.gross_out - self.transfer_out

    @property
    def net_in(self) -> int:
        return self.gross_in - self.transfer_in

    @property
    def out_inflation(self) -> float:
        """Không loại tự chuyển thì tiền ra bị thổi phồng bao nhiêu phần trăm."""
        return self.transfer_out / self.net_out if self.net_out else 0.0


def flow_totals(transactions: pd.DataFrame) -> FlowTotals:
    """Tổng tiền ra / vào trước và sau khi loại các cặp tự chuyển tầng auto.

    "Tiền vào" ở đây chưa phải thu nhập: còn lẫn tiền hoàn — việc tách hoàn tiền
    là của bộ phân loại.
    """
    auto = transactions["transfer_status"].eq(AUTO).fillna(False).astype(bool)
    debit = transactions["direction"].eq(DEBIT).astype(bool)
    amount = transactions["amount"].astype("int64")
    return FlowTotals(
        gross_out=int(amount[debit].sum()),
        gross_in=int(amount[~debit].sum()),
        transfer_out=int(amount[debit & auto].sum()),
        transfer_in=int(amount[~debit & auto].sum()),
    )
