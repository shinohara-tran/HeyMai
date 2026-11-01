"""Tổng hợp bảng giao dịch đã phân loại thành số liệu cho giao diện.

Đầu vào: bảng sau ``categorize`` (có ``category``). Mọi con số ở đây là số
nguyên đồng, không làm tròn — giao diện tự định dạng.

Các khái niệm, theo nhóm trong ``taxonomy.csv``:

    chi tiêu      nhóm chi_tieu (chỉ có tiền ra)
    tiền vào      nhóm tien_vao (lương, thu nhập phụ, hoàn tiền, tiền vào chưa rõ)
    để dành       nhóm tich_luy, chiều tiền ra (gửi tiết kiệm, đầu tư)
    rút để dành   nhóm tich_luy, chiều tiền vào
    tự chuyển     nhóm luan_chuyen, chiều tiền ra — không phải chi tiêu
"""

from __future__ import annotations

import re

import pandas as pd

from .schema import CREDIT, DEBIT
from .taxonomy import INCOME, SAVING, SPENDING, TRANSFER, UNKNOWN_IN, UNKNOWN_OUT, group_of, load_taxonomy
from .text import normalize_text

# Tiền tố loại giao dịch đứng trước tên cửa hàng trong mô tả, ví dụ
# "Thanh Toan Qr Katinat Saigon Kafe", "TT THE 97048017 PLAYSTATION STORE".
_PREFIX = re.compile(
    r"^(?:THANH TOAN(?: QR)?|TT THE \d+|TT|MUA HANG|DICH VU|QR|NAP TIEN|THANH TOAN HOA DON"
    r"|CHUYEN TIEN GD \d+(?: CK TK \d+)?|CK NHAN TIEN GD \d+|CK|CUSTOMER)\b\s*"
)
# Thanh toán thẻ tại máy POS (MB): mô tả chỉ có mã máy, không có tên cửa hàng.
_POS = "POSRETAIL"
POS_LABEL = "Thanh toán thẻ (POS)"
# Tiền tố pháp lý trước tên người nhận là doanh nghiệp.
_LEGAL = re.compile(r"^(?:CONG TY (?:CO PHAN|TNHH)(?: MTV)?|CONG TY|CTY (?:CP|TNHH)|CTCP|HKD)\s+")
# Hậu tố pháp nhân nước ngoài ở cuối tên: "SPOTIFY AB" → "Spotify", "GOOGLE ASIA PTE LTD" → "Google Asia".
_FOREIGN_SUFFIX = re.compile(r"(?:\s+(?:AB|LTD|LIMITED|JSC|INC|CORP|PTE|LLC|GMBH|PLC|BV))+\.?$", re.IGNORECASE)


# Mã ở cuối mô tả: số hợp đồng, số hoá đơn, kỳ ("TRA GOP KY 1 HD 449759", "PHI BAO HIEM AIA HD 77120456").
_CODE_TOKEN = re.compile(r"^(?:[\d.,/:\-]+|[A-Z]{0,4}\d{5,}[A-Z\d]*)$", re.IGNORECASE)
_CODE_WORDS = {"HD", "SO", "MA", "GD", "KY", "REF", "MGD", "SOHD"}


def _tidy(name: str) -> str:
    """Bỏ mã số và hậu tố pháp nhân ở cuối, rồi đổi chữ hoa toàn bộ sang hoa chữ cái đầu cho dễ đọc.

    Chỉ bỏ, không thêm dấu: đoán dấu tiếng Việt sai còn tệ hơn để nguyên không dấu.
    """
    words = name.split()
    while len(words) > 1 and (_CODE_TOKEN.match(words[-1]) or words[-1].upper() in _CODE_WORDS):
        words.pop()
    short = _FOREIGN_SUFFIX.sub("", " ".join(words)).strip() or name
    return short.title() if short.isupper() else short


def _party(counterparty) -> str:
    if counterparty is None or (isinstance(counterparty, float) and pd.isna(counterparty)) or counterparty is pd.NA:
        return ""
    return str(counterparty).strip()


def _strip_prefix_words(description: str) -> tuple[list[str], int]:
    """Số từ đầu tiên của mô tả là tiền tố loại giao dịch."""
    norm = normalize_text(description)
    rest = norm
    while True:
        cut = _PREFIX.sub("", rest, count=1)
        if cut == rest:
            break
        rest = cut
    words = norm.split()
    dropped = len(words) - len(rest.split())
    return words, dropped


def suggest_keyword(description: str, counterparty=None, direction: str | None = None) -> str:
    """Từ khoá gợi ý để người dùng "dạy một lần" cho khoản chưa rõ.

    ``"Thanh Toan Qr Katinat Saigon Kafe"`` -> ``"KATINAT SAIGON KAFE"``.
    Hai mô tả khác tiền tố của cùng một cửa hàng ra cùng một từ khoá, nên
    giao diện gom được chúng thành một câu hỏi.

    Có người nhận / người chuyển (MB) thì gợi ý theo người đó, kèm chiều tiền:
    ``"@-NGUYEN VAN A"`` (tiền ra), ``"@+NGUYEN VAN A"`` (tiền vào). Chuyển khoản
    cho cá nhân thì mô tả không nói gì, còn người nhận thì lặp lại.
    """
    party = _party(counterparty)
    if party:
        sign = {DEBIT: "-", CREDIT: "+"}.get(direction, "")
        return f"@{sign}" + normalize_text(party)
    words, dropped = _strip_prefix_words(description)
    rest = words[dropped:]
    if rest and rest[0].startswith(_POS):
        return _POS
    return " ".join(rest) if rest else " ".join(words)


def merchant_name(description: str, counterparty=None) -> str:
    """Tên hiển thị: bỏ tiền tố loại giao dịch, giữ nguyên chữ gốc.

    Mô tả viết hoa toàn bộ (Techcombank, Vietcombank) được đổi sang viết hoa
    chữ cái đầu cho dễ đọc. Sao kê không có dấu tiếng Việt, tên hiển thị cũng vậy.
    Có người nhận / người chuyển thì lấy tên người đó, bỏ tiền tố pháp lý
    ("CONG TY CO PHAN SHOPEEPAY" → "Shopeepay").
    """
    party = _party(counterparty)
    if party:
        name = _LEGAL.sub("", normalize_text(party)) if party.isupper() else party
        name = name or party
        return _tidy(name)
    _, dropped0 = _strip_prefix_words(description)
    if normalize_text(description).split()[dropped0:dropped0 + 1] and \
            normalize_text(description).split()[dropped0].startswith(_POS):
        return POS_LABEL
    original = str(description).split()
    _, dropped = _strip_prefix_words(description)
    rest = original[dropped:] or original
    return _tidy(" ".join(rest))


def _month(ts: pd.Series) -> pd.Series:
    return ts.dt.strftime("%Y-%m")


def monthly_summary(tx: pd.DataFrame, taxonomy: pd.DataFrame | None = None) -> list[dict]:
    """Số liệu từng tháng, cũ trước mới sau.

    Mỗi tháng gồm tổng chi tiêu, tiền vào, để dành, tự chuyển, phần chưa rõ,
    chia thiết yếu / tuỳ ý, chi theo danh mục và chi theo từng ngày.
    """
    tax = load_taxonomy() if taxonomy is None else taxonomy
    if tx.empty:
        return []

    df = tx.assign(
        month=_month(tx["timestamp"]),
        day=tx["timestamp"].dt.day,
        group=group_of(tx["category"], tax).to_numpy(),
        amount=tx["amount"].astype("int64"),
    )
    essential = dict(zip(tax["ma"], tax["thiet_yeu"]))
    df["essential"] = df["category"].map(essential).fillna("")

    debit = df["direction"].eq(DEBIT)
    credit = df["direction"].eq(CREDIT)
    spend = df["group"].eq(SPENDING)

    # Khoảng thời gian dữ liệu phủ: tháng đầu / tháng cuối có thể chỉ có một phần,
    # so sánh với tháng đủ sẽ sai (sao kê 11/07–11/10 thì tháng 7 và tháng 10 thiếu).
    first_ts, last_ts = df["timestamp"].min().normalize(), df["timestamp"].max().normalize()

    months = []
    for month, m in df.groupby("month", sort=True):
        s = m[spend.loc[m.index]]
        d = debit.loc[m.index]
        c = credit.loc[m.index]
        period = pd.Period(month, freq="M")
        daily = s.groupby("day")["amount"].sum()
        start, end = period.start_time.normalize(), period.end_time.normalize()
        covered_from, covered_to = max(start, first_ts), min(end, last_ts)
        months.append({
            "month": month,
            "days": int(period.days_in_month),
            "covered_from": covered_from.strftime("%Y-%m-%d"),
            "covered_to": covered_to.strftime("%Y-%m-%d"),
            "partial": bool(covered_from > start or covered_to < end),
            "spending": int(s["amount"].sum()),
            "income": int(m.loc[m["group"].eq(INCOME), "amount"].sum()),
            "saved": int(m.loc[m["group"].eq(SAVING) & d, "amount"].sum()),
            "saving_withdrawn": int(m.loc[m["group"].eq(SAVING) & c, "amount"].sum()),
            "transfer_out": int(m.loc[m["category"].eq(TRANSFER) & d, "amount"].sum()),
            "transfer_count": int((m["category"].eq(TRANSFER) & d).sum()),
            "unknown_count": int(m["category"].isin([UNKNOWN_OUT, UNKNOWN_IN]).sum()),
            "unknown_amount": int(m.loc[m["category"].eq(UNKNOWN_OUT), "amount"].sum()),
            "essential": int(s.loc[s["essential"].eq("co"), "amount"].sum()),
            "discretionary": int(s.loc[s["essential"].eq("khong"), "amount"].sum()),
            "unclassified": int(s.loc[s["essential"].eq(""), "amount"].sum()),
            "by_category": {k: int(v) for k, v in
                            s.groupby("category")["amount"].sum().sort_values(ascending=False).items()},
            "daily": [int(daily.get(day, 0)) for day in range(1, period.days_in_month + 1)],
            "transactions": int(len(m)),
        })
    return months
