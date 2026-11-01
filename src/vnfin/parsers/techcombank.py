"""Parser sao kê Techcombank.

Đặc điểm định dạng:
  * Hai cột tách riêng: ``Ghi no`` (tiền ra) và ``Ghi co`` (tiền vào),
    mỗi dòng có đúng một cột có giá trị, dấu phẩy phân cách nghìn: ``78,000``
  * Ngày giờ dạng ``yyyy-mm-dd HH:MM:SS``
"""

from __future__ import annotations

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no


class TechcombankParser(StatementParser):
    source = "TCB"
    display_name = "Techcombank"
    has_time = True

    DATE = "Ngay"
    REF = "So but toan"
    DESC = "Noi dung giao dich"
    DEBIT = "Ghi no"
    CREDIT = "Ghi co"
    required_columns = frozenset({DATE, REF, DESC, DEBIT, CREDIT})

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        has_debit = raw[self.DEBIT].ne("")
        has_credit = raw[self.CREDIT].ne("")

        # Mỗi dòng phải có đúng một bên. Hai bên cùng có hoặc cùng trống
        # thì không biết tiền đi chiều nào — dừng lại thay vì đoán.
        for mask, problem in ((has_debit & has_credit, "có cả Ghi nợ lẫn Ghi có"),
                              (~has_debit & ~has_credit, "trống cả Ghi nợ lẫn Ghi có")):
            if mask.any():
                raise StatementFormatError(
                    f"{self.display_name}: dòng {line_no(mask.idxmax())} {problem}"
                )

        debit = self.amounts(raw[self.DEBIT].where(has_debit, "0"), thousands=",")
        credit = self.amounts(raw[self.CREDIT].where(has_credit, "0"), thousands=",")

        negative = (debit < 0) | (credit < 0)
        if negative.any():
            raise StatementFormatError(
                f"{self.display_name}: dòng {line_no(negative.idxmax())} có số tiền âm "
                "trong cột Ghi nợ/Ghi có — chiều giao dịch đã do cột quyết định"
            )

        return pd.DataFrame({
            "ref": raw[self.REF],
            "timestamp": self.dates(raw[self.DATE], "%Y-%m-%d %H:%M:%S"),
            "description": raw[self.DESC],
            "signed_amount": credit - debit,
        })
