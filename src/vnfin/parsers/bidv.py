"""Parser sao kê BIDV (file .xlsx "Sao kê tài khoản tiền gửi khách hàng", mẫu CT001/KH).

Đặc điểm định dạng (đối chiếu với sao kê thật, test dùng file giả cùng bố cục):
  * Phần đầu: thông tin khách hàng, kỳ sao kê. Dòng tiêu đề tiếng Việt, ngay sau là dòng tiếng Anh trong ngoặc,
    rồi dòng "Số dư đầu kỳ". Phần cuối: "Cộng phát sinh", "Số dư cuối kỳ", chữ ký.
  * Dòng giao dịch là dòng có cột STT là số.
  * Ngày giao dịch có giờ ``dd/mm/yyyy HH:MM:SS``; "Ngày hiệu lực" chỉ có ngày.
  * Hai cột "Phát sinh nợ" / "Phát sinh có" luôn có số, bên không phát sinh ghi 0. Số không có dấu phân cách.
  * "Số chứng từ" (SEQ No.) tăng dần theo từng bút toán của tài khoản: dùng làm mã tham chiếu, hai lần xuất chồng
    kỳ cho ra cùng mã nên khử trùng giữa các file vẫn đúng.
  * Có tên và ngân hàng đối ứng.
"""

from __future__ import annotations

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no


class BIDVParser(StatementParser):
    source = "BIDV"
    display_name = "BIDV"
    has_time = True

    NO = "STT"
    DATE = "Ngày giao dịch"
    REF = "Số chứng từ"
    DEBIT = "Phát sinh nợ"
    CREDIT = "Phát sinh có"
    BALANCE = "Số dư"
    DESC = "Diễn giải"
    PARTY = "Tên đối ứng"
    BANK = "Ngân hàng đối ứng"
    required_columns = frozenset({NO, DATE, "Ngày hiệu lực", REF, DEBIT, CREDIT, BALANCE, DESC})

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        return ~raw[self.NO].str.fullmatch(r"\d+")

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        debit = self.amounts(raw[self.DEBIT].replace("", "0"), thousands=",")
        credit = self.amounts(raw[self.CREDIT].replace("", "0"), thousands=",")
        bad = (debit < 0) | (credit < 0) | ((debit > 0) & (credit > 0)) | ((debit == 0) & (credit == 0))
        if bad.any():
            raise StatementFormatError(f"{self.display_name}: dòng {line_no(bad.idxmax())} phải có đúng một bên nợ hoặc có")
        party = raw[self.PARTY].str.strip() if self.PARTY in raw.columns else pd.Series("", index=raw.index)
        bank = raw[self.BANK].str.strip() if self.BANK in raw.columns else pd.Series("", index=raw.index)
        return pd.DataFrame({
            "ref": raw[self.REF].str.strip(),
            "timestamp": self.dates(raw[self.DATE], "%d/%m/%Y %H:%M:%S"),
            "description": raw[self.DESC].str.replace(r"\s+", " ", regex=True),
            "signed_amount": credit - debit,
            "balance_after": self.amounts(raw[self.BALANCE], thousands=","),
            "counterparty": party.where(party.ne(""), pd.NA),
            "counterparty_bank": bank.where(bank.ne(""), pd.NA),
        })
