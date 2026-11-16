"""Parser sao kê Vietcombank thật (file .xlsx "SAO KÊ TÀI KHOẢN / STATEMENT OF ACCOUNT", xuất từ VCB Digibank).

Khác hẳn định dạng Vietcombank mô phỏng (``vietcombank.py``, dùng cho dữ liệu mẫu). Đặc điểm (đối chiếu với sao kê
thật, test dùng file giả cùng bố cục):
  * Phần đầu: chủ tài khoản, số tài khoản, kỳ sao kê, "Số dư đầu kỳ". Phần cuối: "Tổng số", "Số dư cuối kỳ", lời chào.
  * Tiêu đề song ngữ trong một ô, có xuống dòng: ``"Số tiền ghi nợ/\\nDebit"``.
  * Dòng giao dịch là dòng có cột STT là số.
  * Ô ngày gộp ngày và số chứng từ: ``"01/10/2026\\n5091 - 12345"``. Không có giờ. Số chứng từ làm mã tham chiếu.
  * Nợ / có: dấu phẩy phân cách nghìn, bên không phát sinh để trống.
  * Không có cột người nhận: tách từ nội dung (``... toi <số TK> TEN NGUOI NHAN tai MB``, ``TEN NGUOI chuyen tien``).
"""

from __future__ import annotations

import re

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no

_NAME = r"[A-Z][A-Z .&()-]*?[A-Z)]"
# Tiền ra: "CT tu <TK> <CHU TK> toi <TK hoặc mã QR> <TEN> [_mã] [tai <NGAN HANG>]" ở cuối nội dung.
_OUT = re.compile(rf"\btoi\s+(?:#TKP#\S*?#|\S+\s+)(?P<name>{_NAME})(?:[_ ][\dA-Z]*\d[\dA-Z]*)?(?:\s+tai\s+(?P<bank>[A-Z]+))?\s*$")
# Tiền vào từ VCB khác: "CT tu <TK> <TEN NGUOI GUI> toi ..."
_IN_VCB = re.compile(rf"\bCT tu \d+ (?P<name>{_NAME}) toi\b")
# Tiền vào liên ngân hàng: "[mã.]TEN NGUOI GUI chuyen tien..." / "TEN CHUYEN KHOAN ..."
_IN = re.compile(rf"(?:^|[.#])(?P<name>{_NAME}) (?:chuyen tien|chuyen khoan|CHUYEN KHOAN)\b")


def _party(desc: str, credit: bool) -> tuple[str, str]:
    if not credit:
        m = _OUT.search(desc)
        return (m["name"].strip(), m["bank"] or "") if m else ("", "")
    m = _IN_VCB.search(desc) or _IN.search(desc)
    return (m["name"].strip(), "") if m else ("", "")


class VietcombankAppParser(StatementParser):
    source = "VCB"
    display_name = "Vietcombank (sao kê app)"
    has_time = False

    NO = "STT\nNo."
    DATE = "Ngày/\nTNX Date/ Số CT/ Doc No"
    DEBIT = "Số tiền ghi nợ/\nDebit"
    CREDIT = "Số tiền ghi có/\nCredit"
    BALANCE = "Số dư/\nBalance"
    DESC = "Nội dung chi tiết/\nTransactions in detail"
    required_columns = frozenset({NO, DATE, DEBIT, CREDIT, BALANCE, DESC})

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        return ~raw[self.NO].str.fullmatch(r"\d+")

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        parts = raw[self.DATE].str.extract(r"^(\d{2}/\d{2}/\d{4})\s+(.+)$")
        if parts[0].isna().any():
            raise StatementFormatError(
                f"{self.display_name}: dòng {line_no(parts[0].isna().idxmax())} thiếu ngày hoặc số chứng từ")
        has_debit, has_credit = raw[self.DEBIT].ne(""), raw[self.CREDIT].ne("")
        bad = has_debit == has_credit
        if bad.any():
            raise StatementFormatError(f"{self.display_name}: dòng {line_no(bad.idxmax())} phải có đúng một bên nợ hoặc có")
        debit = self.amounts(raw[self.DEBIT].where(has_debit, "0"), thousands=",")
        credit = self.amounts(raw[self.CREDIT].where(has_credit, "0"), thousands=",")
        desc = raw[self.DESC].str.replace(r"\s+", " ", regex=True).str.strip()
        found = [_party(d, c) for d, c in zip(desc, has_credit)]
        party = pd.Series([p for p, _ in found], index=raw.index)
        bank = pd.Series([b for _, b in found], index=raw.index)
        return pd.DataFrame({
            "ref": parts[1].str.replace(r"\s+", "", regex=True),
            "timestamp": self.dates(parts[0], "%d/%m/%Y"),
            "description": desc,
            "signed_amount": credit - debit,
            "balance_after": self.amounts(raw[self.BALANCE], thousands=","),
            "counterparty": party.where(party.ne(""), pd.NA),
            "counterparty_bank": bank.where(bank.ne(""), pd.NA),
        })
