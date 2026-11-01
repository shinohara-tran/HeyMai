"""Parser sao kê Techcombank thật (file .xlsx "Sổ phụ kiêm phiếu báo nợ / có", tải từ app / web Techcombank).

Khác hẳn định dạng Techcombank mô phỏng (``techcombank.py``, dùng cho dữ liệu mẫu). Đặc điểm (đối chiếu với sao kê thật,
test dùng file giả cùng bố cục):
  * Tiêu đề gộp hai thứ tiếng trong một ô, có xuống dòng: ``"Ngày giao dịch (1)\\nTransaction Date"``. Các ô gộp nên
    cột nằm rải rác (cột 1, 6, 11, 17…), giữa các dòng giao dịch có dòng trống.
  * Bảng kéo dài qua nhiều trang; cuối mỗi trang có dòng "Phiếu này được in từ dịch vụ ngân hàng…" (ngày nằm lệch cột).
  * Dòng giao dịch là dòng có cột ngày dạng ``dd/mm/yyyy`` (không có giờ).
  * "Nợ TKTT" / "Có TKTT": dấu phẩy phân cách nghìn, bên không phát sinh để trống.
  * Trả lãi không có số bút toán: tạo mã từ ngày + số tiền + số dư (ổn định giữa hai lần xuất chồng kỳ).
"""

from __future__ import annotations

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no


class TechcombankSoPhuParser(StatementParser):
    source = "TCB"
    display_name = "Techcombank (sổ phụ)"
    has_time = False

    DATE = "Ngày giao dịch (1)\nTransaction Date"
    PARTY = "Đối tác\nRemitter"
    BANK = "NH Đối tác\nRemitter Bank"
    DESC = "Diễn giải\nDetails"
    REF = "Số bút toán\nTransaction No"
    DEBIT = "Nợ TKTT\nDebit"
    CREDIT = "Có TKTT\nCredit"
    BALANCE = "Số dư (2)\nBalance"
    required_columns = frozenset({DATE, DESC, REF, DEBIT, CREDIT, BALANCE})

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        return ~raw[self.DATE].str.fullmatch(r"\d{2}/\d{2}/\d{4}")

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        has_debit, has_credit = raw[self.DEBIT].ne(""), raw[self.CREDIT].ne("")
        bad = has_debit == has_credit
        if bad.any():
            raise StatementFormatError(f"{self.display_name}: dòng {line_no(bad.idxmax())} phải có đúng một bên nợ hoặc có")
        debit = self.amounts(raw[self.DEBIT].where(has_debit, "0"), thousands=",")
        credit = self.amounts(raw[self.CREDIT].where(has_credit, "0"), thousands=",")
        balance = self.amounts(raw[self.BALANCE], thousands=",")
        signed = credit - debit
        when = self.dates(raw[self.DATE], "%d/%m/%Y")
        ref = raw[self.REF].str.strip()
        made = "NOREF-" + when.dt.strftime("%Y%m%d") + "-" + signed.astype(str) + "-" + balance.astype(str)
        party = raw[self.PARTY].str.strip() if self.PARTY in raw.columns else pd.Series("", index=raw.index)
        bank = raw[self.BANK].str.strip() if self.BANK in raw.columns else pd.Series("", index=raw.index)
        return pd.DataFrame({
            "ref": ref.where(ref.ne(""), made),
            "timestamp": when,
            "description": raw[self.DESC].str.replace(r"\s+", " ", regex=True),
            "signed_amount": signed,
            "balance_after": balance,
            "counterparty": party.where(party.ne(""), pd.NA),
            "counterparty_bank": bank.where(bank.ne(""), pd.NA),
        })
