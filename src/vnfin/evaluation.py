"""Chấm điểm từng mô-đun so với file đáp án ``_ground_truth.csv``.

File đáp án CHỈ được đọc ở đây. Không mô-đun xử lý nào được phép import
file này, nếu không là chấm điểm trên dữ liệu đã nhìn thấy.
"""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from .schema import CREDIT, DEBIT

_DIRECTION = {"thu": CREDIT, "chi": DEBIT}


def load_ground_truth(path) -> pd.DataFrame:
    gt = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    gt = gt.rename(columns={"nguon": "source", "ma_tham_chieu": "ref"})
    gt["so_tien"] = gt["so_tien"].astype("Int64")
    return gt


@dataclass(frozen=True)
class ParserEvaluation:
    expected: int              # giao dịch trong đáp án
    parsed: int                # giao dịch parser trả về
    found: int                 # giao dịch có ở cả hai
    missing: pd.DataFrame      # có trong đáp án, parser bỏ sót
    extra: pd.DataFrame        # parser trả về nhưng đáp án không có (thường là bản trùng chưa khử)
    amount_mismatch: int
    direction_mismatch: int
    date_mismatch: int

    @property
    def perfect(self) -> bool:
        return (self.found == self.expected == self.parsed
                and self.amount_mismatch == self.direction_mismatch == self.date_mismatch == 0)


def true_transfer_pairs(truth: pd.DataFrame) -> pd.DataFrame:
    """Các cặp tự chuyển trong đáp án: một dòng mỗi cặp, chân chuyển và chân nhận."""
    t = truth[truth["ma_cap"] != ""].copy()
    t["txn_id"] = t["source"] + ":" + t["ref"]
    out = t[t["chieu"] == "chi"][["ma_cap", "txn_id", "so_tien"]]
    inn = t[t["chieu"] == "thu"][["ma_cap", "txn_id", "so_tien"]]
    pairs = out.merge(inn, on="ma_cap", suffixes=("_out", "_in"))
    return pairs.rename(columns={
        "txn_id_out": "debit_txn_id", "txn_id_in": "credit_txn_id",
        "so_tien_out": "amount_sent", "so_tien_in": "amount_received",
    })


@dataclass(frozen=True)
class TransferEvaluation:
    true_pairs: int
    auto_correct: int
    auto_wrong: int
    review_correct: int
    review_wrong: int
    missed: int                 # cặp thật không được ghép ở tầng nào
    fee_pairs: int              # cặp thật có chênh lệch phí
    fee_pairs_found: int
    ambiguous: int              # cặp được chọn giữa các ứng viên ngang điểm (đúng hay sai là do may)
    wrong: pd.DataFrame         # chi tiết các cặp ghép nhầm

    @property
    def recall_auto(self) -> float:
        return self.auto_correct / self.true_pairs if self.true_pairs else 0.0

    @property
    def false_rate_auto(self) -> float:
        n = self.auto_correct + self.auto_wrong
        return self.auto_wrong / n if n else 0.0

    @property
    def correct(self) -> int:
        return self.auto_correct + self.review_correct

    @property
    def predicted(self) -> int:
        return self.correct + self.auto_wrong + self.review_wrong

    @property
    def precision(self) -> float:
        return self.correct / self.predicted if self.predicted else 0.0

    @property
    def recall(self) -> float:
        return self.correct / self.true_pairs if self.true_pairs else 0.0

    def meets_plan(self, min_recall: float = 0.90, max_false_rate: float = 0.05) -> bool:
        """Tiêu chí trong plan: tầng tự động tìm đúng trên 90%, ghép nhầm dưới 5%."""
        return self.recall_auto >= min_recall and self.false_rate_auto <= max_false_rate


def evaluate_transfers(pairs: pd.DataFrame, truth: pd.DataFrame) -> TransferEvaluation:
    gt = true_transfer_pairs(truth)
    gt_set = set(zip(gt["debit_txn_id"], gt["credit_txn_id"]))

    p = pairs.copy()
    p["correct"] = [(d, c) in gt_set for d, c in zip(p["debit_txn_id"], p["credit_txn_id"])]
    auto, review = p[p["status"] == "auto"], p[p["status"] == "review"]
    found = set(zip(p.loc[p["correct"], "debit_txn_id"], p.loc[p["correct"], "credit_txn_id"]))

    fee_gt = gt[gt["amount_sent"] != gt["amount_received"]]
    return TransferEvaluation(
        true_pairs=len(gt),
        auto_correct=int(auto["correct"].sum()),
        auto_wrong=int((~auto["correct"]).sum()),
        review_correct=int(review["correct"].sum()),
        review_wrong=int((~review["correct"]).sum()),
        missed=len(gt_set - found),
        fee_pairs=len(fee_gt),
        fee_pairs_found=sum((d, c) in found for d, c in zip(fee_gt["debit_txn_id"], fee_gt["credit_txn_id"])),
        ambiguous=int(p["ambiguous"].sum()) if "ambiguous" in p else 0,
        wrong=p.loc[~p["correct"]].drop(columns="correct"),
    )


# ------------------------------------------------------------------ phân loại

#: 9 tháng đầu để phát triển (dev), 3 tháng cuối để chấm chính thức (test).
#: Ba tháng cuối có những cửa hàng chưa từng xuất hiện trong 9 tháng đầu.
DEV_END = pd.Timestamp("2026-07-01")
SPLITS = ("dev", "test", "all")
_UNKNOWN = {"chua_ro_chi", "chua_ro_thu"}


def split_mask(timestamps: pd.Series, split: str) -> pd.Series:
    if split not in SPLITS:
        raise ValueError(f"split phải là một trong {SPLITS}, nhận {split!r}")
    if split == "dev":
        return timestamps < DEV_END
    if split == "test":
        return timestamps >= DEV_END
    return pd.Series(True, index=timestamps.index)


@dataclass(frozen=True)
class CategoryEvaluation:
    split: str
    n: int                       # giao dịch được chấm: mọi giao dịch trừ phần mô-đun tự chuyển đã quyết
    correct: int
    unknown: int                 # bị xếp "chưa rõ" — luôn tính là sai, vì đáp án không bao giờ là chưa rõ
    amount_total: int
    amount_correct: int
    baseline_accuracy: float     # luôn đoán danh mục phổ biến nhất theo chiều tiền, học từ dev
    per_category: pd.DataFrame   # danh_muc, so_luong, du_doan, dung, precision, recall
    confusions: pd.DataFrame     # dap_an, du_doan, so_luong, so_tien
    wrong: pd.DataFrame          # từng giao dịch sai, để gỡ lỗi (chỉ nên xem ở dev)

    @property
    def accuracy(self) -> float:
        return self.correct / self.n if self.n else 0.0

    @property
    def amount_accuracy(self) -> float:
        """Tỷ lệ TIỀN được xếp đúng. Xếp sai tiền nhà 3,5 triệu nặng hơn xếp sai ly trà đá."""
        return self.amount_correct / self.amount_total if self.amount_total else 0.0

    @property
    def unknown_rate(self) -> float:
        return self.unknown / self.n if self.n else 0.0

    @property
    def decided_accuracy(self) -> float:
        """Độ chính xác trên những giao dịch bộ phân loại DÁM quyết (không tính chưa rõ)."""
        decided = self.n - self.unknown
        return self.correct / decided if decided else 0.0

    def weak_categories(self, min_recall: float = 0.70, min_support: int = 5) -> pd.DataFrame:
        pc = self.per_category
        return pc[(pc["so_luong"] >= min_support) & (pc["recall"] < min_recall)]

    def meets_plan(self, min_accuracy: float = 0.85, min_recall: float = 0.70, min_support: int = 5) -> bool:
        """Tiêu chí plan: đúng trên 85% tổng thể, không danh mục nào dưới 70%.

        Danh mục có ít hơn ``min_support`` giao dịch không xét, vì vài giao dịch
        thì một lần sai đã kéo tỷ lệ xuống quá mạnh để có ý nghĩa.
        """
        return self.accuracy >= min_accuracy and self.weak_categories(min_recall, min_support).empty


def evaluate_categories(categorized: pd.DataFrame, truth: pd.DataFrame, split: str = "dev") -> CategoryEvaluation:
    t = truth.assign(txn_id=truth["source"] + ":" + truth["ref"])[["txn_id", "danh_muc", "chieu"]]
    df = categorized.merge(t, on="txn_id", how="left", validate="one_to_one")
    if df["danh_muc"].isna().any():
        raise ValueError("có giao dịch không tìm thấy trong đáp án — kiểm tra lại parser")

    # Học mốc so sánh từ dev: danh mục phổ biến nhất của mỗi chiều tiền.
    scored = df["category_source"] != "transfer"
    dev = df[scored & split_mask(df["timestamp"], "dev")]
    majority = dev.groupby("direction")["danh_muc"].agg(lambda s: s.value_counts().idxmax()).to_dict()

    d = df[scored & split_mask(df["timestamp"], split)].copy()
    d["dung"] = d["category"] == d["danh_muc"]
    amount = d["amount"].astype("int64")

    truth_counts = d["danh_muc"].value_counts().rename("so_luong")
    pred_counts = d["category"].value_counts().rename("du_doan")
    hit_counts = d.loc[d["dung"], "danh_muc"].value_counts().rename("dung")
    pc = pd.concat([truth_counts, pred_counts, hit_counts], axis=1).fillna(0).astype(int)
    pc["precision"] = (pc["dung"] / pc["du_doan"]).where(pc["du_doan"] > 0, 0.0)
    pc["recall"] = (pc["dung"] / pc["so_luong"]).where(pc["so_luong"] > 0, float("nan"))
    pc = pc.rename_axis("danh_muc").reset_index().sort_values("so_luong", ascending=False)

    wrong = d[~d["dung"]]
    conf = (wrong.assign(so_tien=wrong["amount"].astype("int64"))
            .groupby(["danh_muc", "category"])
            .agg(so_luong=("txn_id", "size"), so_tien=("so_tien", "sum"))
            .reset_index().rename(columns={"danh_muc": "dap_an", "category": "du_doan"})
            .sort_values(["so_luong", "so_tien"], ascending=False))

    baseline = (d["direction"].map(majority) == d["danh_muc"]).mean() if len(d) else 0.0
    return CategoryEvaluation(
        split=split,
        n=len(d),
        correct=int(d["dung"].sum()),
        unknown=int(d["category"].isin(_UNKNOWN).sum()),
        amount_total=int(amount.sum()),
        amount_correct=int(amount[d["dung"]].sum()),
        baseline_accuracy=float(baseline),
        per_category=pc.reset_index(drop=True),
        confusions=conf.reset_index(drop=True),
        wrong=wrong[["txn_id", "timestamp", "description", "amount", "direction",
                     "danh_muc", "category", "category_source"]].reset_index(drop=True),
    )


def evaluate_parser(parsed: pd.DataFrame, truth: pd.DataFrame) -> ParserEvaluation:
    """So từng giao dịch theo (nguồn, mã tham chiếu): có mặt, số tiền, chiều, ngày."""
    merged = truth.merge(parsed, on=["source", "ref"], how="outer", indicator=True)
    both = merged[merged["_merge"] == "both"]

    return ParserEvaluation(
        expected=len(truth),
        parsed=len(parsed),
        found=len(both),
        missing=merged.loc[merged["_merge"] == "left_only", ["source", "ref", "ngay", "so_tien"]],
        extra=merged.loc[merged["_merge"] == "right_only", ["source", "ref", "description", "amount"]],
        amount_mismatch=int((both["so_tien"] != both["amount"]).sum()),
        direction_mismatch=int((both["chieu"].map(_DIRECTION) != both["direction"]).sum()),
        date_mismatch=int((both["ngay"] != both["timestamp"].dt.strftime("%Y-%m-%d")).sum()),
    )


# ------------------------------------------------------------------ định kỳ

#: Loại / kiểu số tiền của mô-đun định kỳ → tên tương ứng trong đáp án.
_KIND_TRUTH = {"income": "thu_nhap", "saving": "de_danh", "bill": "hoa_don", "subscription": "dang_ky"}
_PATTERN_TRUTH = {"fixed": "co_dinh", "variable": "bien_dong"}


def load_recurring_truth(path) -> pd.DataFrame:
    """Đáp án định kỳ: mỗi khoản một dòng (``_recurring_truth.csv``)."""
    return pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")


def true_price_changes(rec_truth: pd.DataFrame) -> set[tuple[str, str, int, int]]:
    """{(mã khoản, tháng đầu ở mức mới, mức cũ, mức mới)} — cột ``doi_muc`` dạng "2026-04:260000>299000"."""
    out = set()
    for key, raw in zip(rec_truth["ma_dinh_ky"], rec_truth["doi_muc"]):
        for item in filter(None, raw.split(";")):
            month, levels = item.split(":")
            old, new = levels.split(">")
            out.add((key, month, int(old), int(new)))
    return out


def series_truth_keys(series_txn_ids: list[str], truth: pd.DataFrame) -> tuple[str, float]:
    """Khoản đáp án chiếm đa số trong một khoản tìm được, kèm tỉ lệ ("" = không phải định kỳ)."""
    tk = dict(zip(truth["source"] + ":" + truth["ref"], truth["ma_dinh_ky"]))
    keys = pd.Series([tk.get(t, "") for t in series_txn_ids])
    if keys.empty:
        return "", 0.0
    top = keys.value_counts()
    return str(top.index[0]), float(top.iloc[0] / len(keys))


@dataclass(frozen=True)
class RecurringEvaluation:
    expected: int                  # khoản định kỳ trong đáp án
    detected: int                  # khoản mô-đun tìm ra
    found: list[str]               # mã đáp án đã tìm thấy
    missing: list[str]             # mã đáp án bị sót
    false_positives: list[str]     # tên khoản báo nhầm (không phải định kỳ)
    split: list[str]               # mã đáp án bị tách thành nhiều khoản
    kind_correct: int              # trong các khoản tìm thấy: đúng loại (lương / để dành / hoá đơn / đăng ký)
    pattern_correct: int           # …đúng kiểu số tiền (cố định / biến động)
    txn_recall: float              # tỉ lệ giao dịch của các khoản tìm thấy được gom vào đúng khoản
    changes_expected: int
    changes_found: int
    changes_false: list[str]       # lần đổi giá báo nhầm

    def meets_plan(self, min_found: int | None = None, max_false: int = 2) -> bool:
        """Tiêu chí: tìm ≥ (đáp án − 1), báo nhầm ≤ 2, không tách đôi khoản nào,
        tìm đủ mọi lần đổi giá và không báo nhầm lần nào."""
        need = self.expected - 1 if min_found is None else min_found
        return (len(self.found) >= need and len(self.false_positives) <= max_false and not self.split
                and self.changes_found == self.changes_expected and not self.changes_false)


def evaluate_recurring(series, truth: pd.DataFrame, rec_truth: pd.DataFrame,
                       period: tuple[pd.Timestamp, pd.Timestamp] | None = None) -> RecurringEvaluation:
    """Chấm danh sách ``RecurringSeries`` so với đáp án.

    ``period``: khi chỉ chạy trên một khoảng thời gian, chỉ đòi những khoản đáp án
    có ít nhất 3 lần trong khoảng đó, và chỉ đòi những lần đổi giá thấy được
    (có ít nhất một lần ở mức cũ trong khoảng).
    """
    t = truth
    if period is not None:
        day = pd.to_datetime(t["ngay"])
        t = t[(day >= period[0]) & (day < period[1])]
    counts = t.loc[t["ma_dinh_ky"] != "", "ma_dinh_ky"].value_counts()
    expected = set(counts[counts >= 3].index)
    meta = rec_truth.set_index("ma_dinh_ky")

    matched: dict[str, list] = {}
    false_pos = []
    for s in series:
        key, share = series_truth_keys(s.txn_ids, truth)
        if key == "" or share < 0.5:
            false_pos.append(s.name)
        else:
            matched.setdefault(key, []).append(s)
    found = sorted(k for k in matched if k in expected)
    kind_ok = pattern_ok = 0
    covered = total = 0
    for key in found:
        s = max(matched[key], key=lambda x: x.count)
        kind_ok += _KIND_TRUTH.get(s.kind) == meta.loc[key, "nhom"]
        pattern_ok += _PATTERN_TRUTH.get(s.pattern) == meta.loc[key, "kieu_so_tien"]
        ids = set(t.loc[t["ma_dinh_ky"] == key, "source"] + ":" + t.loc[t["ma_dinh_ky"] == key, "ref"])
        covered += len(ids & set(s.txn_ids))
        total += len(ids)

    # Đổi giá: chỉ đòi những lần thấy được trong khoảng đang chấm.
    months = set(pd.to_datetime(t["ngay"]).dt.strftime("%Y-%m"))
    want = {c for c in true_price_changes(rec_truth)
            if c[0] in expected and c[1] in months
            and (pd.Period(c[1], freq="M") - 1).strftime("%Y-%m") in months}
    got, wrong = set(), []
    for key, lst in matched.items():
        for s in lst:
            for c in s.changes:
                item = (key, c.date[:7], c.old, c.new)
                if item in want:
                    got.add(item)
                else:
                    wrong.append(f"{s.name} {c.date[:7]}: {c.old:,} → {c.new:,}")
    for s in series:
        if s.name in false_pos:
            wrong += [f"{s.name} {c.date[:7]}: {c.old:,} → {c.new:,}" for c in s.changes]

    return RecurringEvaluation(
        expected=len(expected), detected=len(series), found=found,
        missing=sorted(expected - set(found)), false_positives=false_pos,
        split=sorted(k for k, v in matched.items() if len(v) > 1),
        kind_correct=kind_ok, pattern_correct=pattern_ok,
        txn_recall=covered / total if total else 0.0,
        changes_expected=len(want), changes_found=len(got), changes_false=wrong,
    )
