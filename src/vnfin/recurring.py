"""Phát hiện khoản định kỳ, dịch vụ đang đăng ký và đổi giá.

Vấn đề
------
Người dùng muốn biết "tháng nào cũng mất bao nhiêu tiền không cắt được": tiền
nhà, trả góp, Netflix, phí gym… Sao kê không có cột nào nói khoản nào là định
kỳ. Phải nhìn **hành vi**: cùng một nơi nhận tiền, đều đặn theo chu kỳ.

Cách làm
--------
1. **Gom nhóm.** Mỗi giao dịch có một khoá: tên cửa hàng / người nhận sau khi bỏ
   tiền tố loại giao dịch và mọi từ có chữ số (mã thẻ, mã hoá đơn, tháng/năm),
   kèm chiều tiền. ``"TT THE 97041234 NETFLIX.COM"`` → ``chi|NETFLIX.COM``,
   ``"LUONG THANG 10/2025 CTY TNHH ABC"`` → ``thu|LUONG THANG CTY TNHH ABC``.
   Tự chuyển giữa các ví và khoản ghi tay không tham gia: tiền nạp ví hai lần
   một tháng trông rất giống định kỳ nhưng tiền vẫn là của mình.
2. **Tìm chu kỳ.** Tính khoảng cách ngày giữa các lần liên tiếp và so với các
   chu kỳ quen thuộc (tuần, hai tuần, tháng, quý). Mỗi chu kỳ có một khoảng
   chấp nhận rộng (tháng: 25–36 ngày) vì ngày trừ tiền xê dịch vài ngày và
   tháng dài ngắn khác nhau. Lỡ một kỳ (khoảng cách gấp đôi) vẫn được chấp nhận.
3. **Tách theo mức tiền khi cả nhóm không đều.** Một người nhận có thể vừa là
   chủ nhà (3,5 triệu mỗi tháng) vừa được chuyển vài khoản lặt vặt. Khi cả nhóm
   không có chu kỳ, thử từng mức tiền riêng.
4. **Cố định hay biến động.** Chia dãy số tiền thành từng đoạn liền nhau cùng
   một mức (lệch ≤ 3%). Nếu các đoạn dài từ hai lần trở lên phủ ≥ 80% số lần
   thì là khoản **cố định**, mỗi lần chuyển đoạn là một lần **đổi giá**. Còn
   lại là **biến động** (tiền điện lên xuống mỗi tháng): không bao giờ báo đổi
   giá cho khoản biến động.
5. **Còn hay đã ngừng.** So lần cuối với ngày cuối của chính sao kê chứa nó: quá
   một chu kỳ cộng một tuần mà không thấy thì coi là đã ngừng trừ tiền.

Đổi giá khác dao động ở chỗ: đổi giá là một bước nhảy rồi **đứng yên** ở mức mới
(Netflix 260k → 299k rồi giữ 299k), dao động là lên xuống liên tục. Mức mới mới
thấy một lần thì vẫn báo nhưng ghi ``confirmed=False`` ("vừa đổi, chờ tháng sau").

Hợp đồng đầu ra: ``detect_recurring`` trả về danh sách khoản định kỳ và bảng
"giao dịch → mã khoản định kỳ". Mã khoản là băm của khoá nhóm, nên giữ nguyên
qua các lần phân tích (kế hoạch tháng lưu mã này để biết khoản nào là cố định).
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import asdict, dataclass, field

import numpy as np
import pandas as pd

from .schema import CREDIT, DEBIT
from .summary import merchant_name, suggest_keyword
from .taxonomy import INCOME, INTERNAL, SAVING, SPENDING, UNKNOWN_OUT, group_of, load_taxonomy

# ------------------------------------------------------------------ cấu hình

#: Chu kỳ: (số ngày danh nghĩa, khoảng cách tối thiểu, tối đa, số lần tối thiểu).
#: Chu kỳ ngắn cần nhiều lần hơn: ba lần cách nhau một tuần dễ là trùng hợp.
PERIODS: dict[str, tuple[float, int, int, int]] = {
    "weekly": (7.0, 5, 9, 5),
    "biweekly": (14.0, 12, 17, 4),
    "monthly": (30.44, 25, 36, 3),
    "quarterly": (91.3, 80, 102, 3),
}
PERIOD_NAMES = {"weekly": "hằng tuần", "biweekly": "hai tuần một lần",
                "monthly": "hằng tháng", "quarterly": "hằng quý"}

#: Loại khoản định kỳ, theo thứ tự hiển thị.
INCOME_KIND = "income"           # lương, trợ cấp
SAVING_KIND = "saving"           # gửi tiết kiệm, đầu tư đều đặn
BILL_KIND = "bill"               # nghĩa vụ phải trả: nhà, điện nước, trả góp, bảo hiểm
SUBSCRIPTION_KIND = "subscription"   # dịch vụ đăng ký: Netflix, Spotify, phòng gym
OTHER_KIND = "other"             # đều đặn nhưng chưa rõ là gì (chuyển cho một người mỗi tháng)
KINDS = (INCOME_KIND, SAVING_KIND, BILL_KIND, SUBSCRIPTION_KIND, OTHER_KIND)

FIXED = "fixed"
VARIABLE = "variable"

#: Danh mục chi là nghĩa vụ (hoá đơn), không phải dịch vụ tự chọn đăng ký.
OBLIGATIONS = frozenset({"nha_o", "hoa_don", "tra_no", "bao_hiem"})
#: Danh mục chưa nói được khoản đó là gì: đều đặn thì vẫn là "khác".
VAGUE = frozenset({UNKNOWN_OUT, "chuyen_nguoi_khac"})

#: Đuôi vô nghĩa còn lại sau khi bỏ số: "TRA GOP KY 12 HD 554433" → "Tra Gop".
_TAIL_WORDS = {"KY", "HD", "SO", "MA", "GD", "T", "THANG", "NGAY"}
_HAS_DIGIT = re.compile(r"\d")
_HAS_LETTER = re.compile(r"[A-Z]")


@dataclass(frozen=True)
class RecurringConfig:
    amount_tolerance: float = 0.03   # cùng một mức nếu lệch không quá 3% (giá theo USD đổi ra VND nhích nhẹ)
    amount_floor: int = 1_000        # …hoặc không quá 1.000đ
    fixed_coverage: float = 0.80     # đoạn cùng mức phải phủ ngần này số lần thì mới là cố định
    max_bad_share: float = 0.10      # tỉ lệ khoảng cách lạc nhịp chấp nhận được (12 lần → 1 lần lạc)
    min_regular_share: float = 0.60  # khoảng cách đúng chu kỳ (không tính lần lỡ kỳ) tối thiểu
    stop_grace_days: int = 7         # quá một chu kỳ + ngần này ngày mà không thấy → đã ngừng
    include_transfers: bool = False  # chỉ để chấm điểm: xét cả tiền tự chuyển (để thấy vì sao phải loại)


# ------------------------------------------------------------------ kết quả

@dataclass(frozen=True)
class PriceChange:
    date: str            # ngày đầu tiên ở mức mới
    old: int
    new: int
    confirmed: bool      # mức mới đã lặp lại ít nhất hai lần

    @property
    def up(self) -> bool:
        return self.new > self.old

    @property
    def pct(self) -> float:
        return (self.new - self.old) / self.old if self.old else 0.0


@dataclass(frozen=True)
class RecurringSeries:
    id: str
    key: str                 # khoá nhóm, ví dụ "chi|NETFLIX.COM" (thêm "#<mức>" nếu tách theo mức tiền)
    name: str                # tên hiển thị
    direction: str
    category: str
    kind: str                # income | saving | bill | subscription | other
    pattern: str             # fixed | variable
    period: str              # weekly | biweekly | monthly | quarterly
    period_days: float
    count: int
    first_date: str
    last_date: str
    typical_day: int | None  # ngày trong tháng (chu kỳ tháng / quý)
    amount: int              # số tiền dự kiến lần tới
    amount_min: int
    amount_max: int
    monthly_amount: int      # quy ra mỗi tháng (chu kỳ tuần × 4,35…)
    next_date: str | None
    seen_until: str          # ngày cuối của sao kê chứa khoản này
    active: bool             # False: quá hạn lâu mà không thấy → đã ngừng trừ tiền
    overdue: bool            # đã qua ngày dự kiến (trong sao kê) mà chưa thấy, nhưng chưa tới mức "ngừng"
    changes: list[PriceChange] = field(default_factory=list)
    txn_ids: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        d["changes"] = [{**asdict(c), "up": c.up, "pct": round(c.pct, 4)} for c in self.changes]
        return d


@dataclass(frozen=True)
class RecurringResult:
    series: list[RecurringSeries]
    membership: dict[str, str]       # mã giao dịch → mã khoản định kỳ

    def by_kind(self, kind: str) -> list[RecurringSeries]:
        return [s for s in self.series if s.kind == kind]

    @property
    def price_changes(self) -> list[tuple[RecurringSeries, PriceChange]]:
        return [(s, c) for s in self.series for c in s.changes]


# ------------------------------------------------------------------ khoá nhóm

def _clean_tokens(text: str) -> list[str]:
    return [w for w in text.split() if _HAS_LETTER.search(w) and not _HAS_DIGIT.search(w)]


def series_key(description: str, counterparty=None, direction: str | None = None) -> str:
    """Khoá gom nhóm: nơi nhận tiền + chiều tiền, bỏ mọi phần thay đổi theo từng lần.

    ``series_key("TT THE 97041234 NETFLIX.COM", None, "debit")`` → ``"chi|NETFLIX.COM"``.
    Có cột người nhận (MB) thì gom theo người nhận: ``"chi|@NGUYEN VAN A"``.
    """
    base = suggest_keyword(description, counterparty, direction)
    party = base.startswith("@")
    words = _clean_tokens(base.lstrip("@-+"))
    if not words:   # mô tả toàn số và tiền tố: lấy mọi chữ còn lại của mô tả
        words = _clean_tokens(base) or [base]
    side = "thu" if direction == CREDIT else "chi"
    return f"{side}|{'@' if party else ''}{' '.join(words)}"


def _display_name(description: str, counterparty) -> str:
    words = [w for w in merchant_name(description, counterparty).split() if not _HAS_DIGIT.search(w)]
    while len(words) > 1 and words[-1].upper() in _TAIL_WORDS:
        words.pop()
    return " ".join(words) or merchant_name(description, counterparty)


def _series_id(key: str) -> str:
    return "dk-" + hashlib.sha1(key.encode("utf-8")).hexdigest()[:10]


# ------------------------------------------------------------------ chu kỳ

@dataclass(frozen=True)
class _Rhythm:
    period: str
    regular: int     # khoảng cách đúng chu kỳ
    missed: int      # khoảng cách gấp đôi (lỡ một kỳ)
    bad: int


def find_period(dates: pd.Series, config: RecurringConfig = RecurringConfig()) -> _Rhythm | None:
    """Chu kỳ phù hợp nhất với dãy ngày đã sắp xếp, hoặc ``None`` nếu không đều."""
    days = pd.to_datetime(dates).dt.normalize()
    gaps = days.diff().dt.days.dropna().to_numpy()
    if len(gaps) == 0:
        return None
    best = None
    for name, (_nominal, lo, hi, min_count) in PERIODS.items():
        if len(days) < min_count:
            continue
        regular = int(((gaps >= lo) & (gaps <= hi)).sum())
        missed = int(((gaps >= 2 * lo) & (gaps <= 2 * hi)).sum())
        bad = len(gaps) - regular - missed
        if bad > int(config.max_bad_share * len(gaps)):
            continue
        if regular < 2 or regular < config.min_regular_share * len(gaps):
            continue
        rhythm = _Rhythm(name, regular, missed, bad)
        if best is None or (regular, -bad) > (best.regular, -best.bad):
            best = rhythm
    return best


# ------------------------------------------------------------------ mức tiền

def _same_level(a: float, b: float, config: RecurringConfig) -> bool:
    return abs(a - b) <= max(config.amount_floor, config.amount_tolerance * max(a, b))


def _segments(amounts: list[int], config: RecurringConfig) -> list[list[int]]:
    """Chia dãy số tiền thành các đoạn liền nhau cùng một mức. Trả về chỉ số."""
    segs: list[list[int]] = []
    for i, a in enumerate(amounts):
        if segs and _same_level(a, float(np.median([amounts[j] for j in segs[-1]])), config):
            segs[-1].append(i)
        else:
            segs.append([i])
    return segs


@dataclass(frozen=True)
class _Pattern:
    pattern: str
    levels: list[tuple[int, int, bool]]   # (chỉ số lần đầu, mức tiền, đoạn vững) theo thứ tự thời gian


def amount_pattern(amounts: list[int], config: RecurringConfig = RecurringConfig()) -> _Pattern:
    """Cố định (có thể đổi giá vài lần) hay biến động.

    Một đoạn là "vững" nếu dài từ hai lần, hoặc là đoạn đầu dài một lần đứng ngay
    trước một đoạn dài ≥ 3 lần (dữ liệu bắt đầu đúng lúc sắp đổi giá), hoặc đoạn cuối
    dài một lần đứng ngay sau một đoạn dài ≥ 3 lần (vừa đổi giá, chưa kịp lặp lại).
    """
    segs = _segments(amounts, config)
    solid = [len(s) >= 2 for s in segs]
    # Đoạn một lần ở hai đầu chỉ được tính khi đoạn kề nó đã lặp ≥ 3 lần: hai hoá đơn nước
    # tình cờ gần bằng nhau rồi một hoá đơn khác không có nghĩa là "vừa đổi giá".
    if len(segs) >= 2 and len(segs[0]) == 1 and len(segs[1]) >= 3:
        solid[0] = True
    if len(segs) >= 2 and len(segs[-1]) == 1 and len(segs[-2]) >= 3:
        solid[-1] = True
    covered = sum(len(s) for s, ok in zip(segs, solid) if ok)
    if not any(solid) or covered < config.fixed_coverage * len(amounts):
        return _Pattern(VARIABLE, [])
    levels = [(s[0], int(np.median([amounts[j] for j in s])), len(s) >= 2)
              for s, ok in zip(segs, solid) if ok]
    return _Pattern(FIXED, levels)


def _changes(levels: list[tuple[int, int, bool]], dates: list[pd.Timestamp],
             config: RecurringConfig) -> list[PriceChange]:
    out = []
    for (_i0, old, _c0), (i1, new, c1) in zip(levels, levels[1:]):
        if _same_level(old, new, config):     # một lần lệch chen giữa hai đoạn cùng mức: không phải đổi giá
            continue
        out.append(PriceChange(date=dates[i1].strftime("%Y-%m-%d"), old=old, new=new, confirmed=c1))
    return out


# ------------------------------------------------------------------ ngày dự kiến

def _add_months(ts: pd.Timestamp, months: int, day: int) -> pd.Timestamp:
    p = pd.Period(ts, freq="M") + months
    return pd.Timestamp(year=p.year, month=p.month, day=min(day, p.days_in_month))


def _next_date(last: pd.Timestamp, period: str, typical_day: int | None) -> pd.Timestamp:
    if period == "monthly":
        return _add_months(last, 1, typical_day or last.day)
    if period == "quarterly":
        return _add_months(last, 3, typical_day or last.day)
    return last + pd.Timedelta(days=PERIODS[period][0])


# ------------------------------------------------------------------ phát hiện

def _eligible(tx: pd.DataFrame, tax: pd.DataFrame, config: RecurringConfig) -> pd.Series:
    """Giao dịch được xét: từ sao kê, không phải tiền tự chuyển (kể cả cặp đang chờ xác nhận)."""
    ok = tx["source"].ne("MANUAL")
    if not config.include_transfers:
        group = pd.Series(group_of(tx["category"], tax).to_numpy(), index=tx.index)
        ok &= group.ne(INTERNAL)
        if "transfer_id" in tx.columns:
            ok &= tx["transfer_id"].isna()
    return ok.fillna(False).astype(bool)


def _kind(direction: str, category: str, pattern: str, groups: dict[str, str]) -> str:
    group = groups.get(category)
    if direction == CREDIT:
        return INCOME_KIND if group == INCOME else OTHER_KIND
    if group == SAVING:
        return SAVING_KIND
    if group != SPENDING:
        return OTHER_KIND
    if category in OBLIGATIONS:
        return BILL_KIND
    if pattern == FIXED and category not in VAGUE:
        return SUBSCRIPTION_KIND
    return OTHER_KIND


def _build(g: pd.DataFrame, key: str, rhythm: _Rhythm, pat: _Pattern, seen_until: pd.Timestamp,
           groups: dict[str, str], config: RecurringConfig) -> RecurringSeries:
    g = g.sort_values("timestamp", kind="stable")
    dates = [pd.Timestamp(t).normalize() for t in g["timestamp"]]
    amounts = [int(a) for a in g["amount"]]
    last = dates[-1]
    nominal, _lo, hi, _n = PERIODS[rhythm.period]
    typical_day = int(np.median([d.day for d in dates])) if rhythm.period in ("monthly", "quarterly") else None
    nxt = _next_date(last, rhythm.period, typical_day)
    gap = (seen_until.normalize() - last).days

    if pat.pattern == FIXED:
        amount = amounts[-1]
    else:
        # Trung vị 3 lần gần nhất: chạy thử lùi từng tháng trên dữ liệu mẫu, cách này sai ít nhất
        # (xem docs/decisions/08-dinh-ky.md); trung vị không bị một tháng đột biến kéo lệch.
        amount = int(round(np.median(amounts[-3:]) / 1000)) * 1000
    category = g["category"].iloc[-1]
    direction = g["direction"].iloc[-1]
    return RecurringSeries(
        id=_series_id(key), key=key,
        name=_display_name(str(g["description"].iloc[-1]), g["counterparty"].iloc[-1]
                           if "counterparty" in g.columns else None),
        direction=direction, category=category,
        kind=_kind(direction, category, pat.pattern, groups),
        pattern=pat.pattern, period=rhythm.period, period_days=nominal,
        count=len(g), first_date=dates[0].strftime("%Y-%m-%d"), last_date=last.strftime("%Y-%m-%d"),
        typical_day=typical_day, amount=amount, amount_min=min(amounts), amount_max=max(amounts),
        monthly_amount=int(round(amount * PERIODS["monthly"][0] / nominal / 1000)) * 1000
        if rhythm.period != "monthly" else amount,
        next_date=nxt.strftime("%Y-%m-%d"),
        seen_until=seen_until.strftime("%Y-%m-%d"),
        active=gap <= hi + config.stop_grace_days,
        overdue=gap <= hi + config.stop_grace_days and nxt < seen_until.normalize(),
        changes=_changes(pat.levels, dates, config) if pat.pattern == FIXED else [],
        txn_ids=[str(t) for t in g["txn_id"]],
    )


def _level_subsets(g: pd.DataFrame, config: RecurringConfig) -> list[tuple[int, pd.DataFrame]]:
    """Các tập con cùng một mức tiền (dùng khi cả nhóm không có chu kỳ)."""
    amounts = sorted(int(a) for a in g["amount"])
    levels: list[list[int]] = []
    for a in amounts:
        if levels and _same_level(a, float(np.median(levels[-1])), config):
            levels[-1].append(a)
        else:
            levels.append([a])
    out = []
    for lv in levels:
        lo, hi = min(lv), max(lv)
        sub = g[(g["amount"] >= lo) & (g["amount"] <= hi)]
        out.append((int(np.median(lv)), sub))
    return out


def detect_recurring(tx: pd.DataFrame, taxonomy: pd.DataFrame | None = None,
                     config: RecurringConfig = RecurringConfig()) -> RecurringResult:
    """Tìm các khoản định kỳ trong bảng giao dịch đã phân loại (sau ``categorize``)."""
    tax = load_taxonomy() if taxonomy is None else taxonomy
    groups = dict(zip(tax["ma"], tax["nhom"]))
    if tx.empty:
        return RecurringResult([], {})

    # Ngày cuối của từng nguồn: khoản ở Techcombank so với sao kê Techcombank, không với ví khác.
    source_end = tx.groupby("source")["timestamp"].max()
    df = tx[_eligible(tx, tax, config)].copy()
    if df.empty:
        return RecurringResult([], {})
    party = df["counterparty"] if "counterparty" in df.columns else pd.Series(pd.NA, index=df.index)
    df["_key"] = [series_key(str(d), p if pd.notna(p) else None, direction)
                  for d, p, direction in zip(df["description"], party, df["direction"])]
    df = df.sort_values(["timestamp", "txn_id"], kind="stable")

    series: list[RecurringSeries] = []
    for key, g in df.groupby("_key", sort=True):
        min_needed = min(p[3] for p in PERIODS.values())
        if len(g) < min_needed:
            continue
        seen_until = source_end[list(set(g["source"]))].max()
        rhythm = find_period(g["timestamp"], config)
        if rhythm is not None:
            pat = amount_pattern([int(a) for a in g["amount"]], config)
            series.append(_build(g, key, rhythm, pat, seen_until, groups, config))
            continue
        # Cả nhóm không đều: thử từng mức tiền riêng (chỉ nhận khoản cố định).
        for level, sub in _level_subsets(g, config):
            if len(sub) < min_needed:
                continue
            rhythm = find_period(sub["timestamp"], config)
            if rhythm is None:
                continue
            pat = amount_pattern([int(a) for a in sub["amount"]], config)
            if pat.pattern == FIXED:
                series.append(_build(sub, f"{key}#{level}", rhythm, pat, seen_until, groups, config))

    order = {k: i for i, k in enumerate(KINDS)}
    series.sort(key=lambda s: (order[s.kind], not s.active, -s.monthly_amount, s.name))
    membership = {t: s.id for s in series for t in s.txn_ids}
    return RecurringResult(series, membership)


def fixed_monthly_total(result: RecurringResult) -> int:
    """Tổng tiền định kỳ phải chi mỗi tháng (hoá đơn + đăng ký + khác), chỉ khoản còn hoạt động."""
    return sum(s.monthly_amount for s in result.series
               if s.active and s.direction == DEBIT and s.kind != SAVING_KIND)
