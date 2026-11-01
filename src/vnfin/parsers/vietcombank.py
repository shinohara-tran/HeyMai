"""Parser sao kê Vietcombank.

Đặc điểm định dạng:
  * Một cột số tiền có dấu, dấu chấm phân cách nghìn: ``-1.692.000``
  * Ngày dạng ``dd/mm/yyyy``, KHÔNG có giờ
  * Có cột số dư lũy kế sau mỗi giao dịch — dùng để tự kiểm tra parser
"""

from __future__ import annotations

import pandas as pd

from .base import StatementParser


class VietcombankParser(StatementParser):
    source = "VCB"
    display_name = "Vietcombank"
    has_time = False

    DATE = "Ngay giao dich"
    REF = "So tham chieu"
    DESC = "Mo ta"
    AMOUNT = "So tien"
    BALANCE = "So du"
    required_columns = frozenset({DATE, REF, DESC, AMOUNT, BALANCE})

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        return pd.DataFrame({
            "ref": raw[self.REF],
            "timestamp": self.dates(raw[self.DATE], "%d/%m/%Y"),
            "description": raw[self.DESC],
            "signed_amount": self.amounts(raw[self.AMOUNT], thousands="."),
            "balance_after": self.amounts(raw[self.BALANCE], thousands="."),
        })
