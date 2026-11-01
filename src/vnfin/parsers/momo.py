"""Parser lịch sử giao dịch ví MoMo.

Đặc điểm định dạng:
  * Số tiền có dấu bắt buộc và hậu tố ``d``: ``-136,000d``, ``+1,500,000d``
  * Ngày giờ dạng ``dd-mm-yyyy HH:MM``
  * Có cột trạng thái — giao dịch thất bại vẫn hiện trong lịch sử
  * Mô tả bị viết hoa chữ cái đầu mỗi từ (Title Case); parser GIỮ NGUYÊN,
    việc làm sạch là của bộ phân loại
"""

from __future__ import annotations

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no

_SUCCESS = {"thanh cong", "thành công"}


class MomoParser(StatementParser):
    source = "MOMO"
    display_name = "MoMo"
    has_time = True

    TIME = "Thoi gian"
    REF = "Ma giao dich"
    TYPE = "Loai giao dich"
    DESC = "Mo ta"
    AMOUNT = "So tien"
    STATUS = "Trang thai"
    required_columns = frozenset({TIME, REF, TYPE, DESC, AMOUNT, STATUS})

    def filter_rows(self, raw: pd.DataFrame) -> tuple[pd.DataFrame, int]:
        """Giao dịch thất bại không làm tiền dịch chuyển, nên không phải giao dịch."""
        ok = raw[self.STATUS].str.lower().isin(_SUCCESS)
        return raw[ok], int((~ok).sum())

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        # MoMo không có cột chiều giao dịch riêng: dấu + / - là thông tin duy nhất.
        # Thiếu dấu thì không biết tiền vào hay ra, nên bắt buộc phải có.
        unsigned = ~raw[self.AMOUNT].str.match(r"^[+-]")
        if unsigned.any():
            idx = unsigned.idxmax()
            raise StatementFormatError(
                f"{self.display_name}: dòng {line_no(idx)}, số tiền {raw.at[idx, self.AMOUNT]!r} "
                "thiếu dấu + hoặc -, không xác định được chiều giao dịch"
            )

        return pd.DataFrame({
            "ref": raw[self.REF],
            "timestamp": self.dates(raw[self.TIME], "%d-%m-%Y %H:%M"),
            "description": raw[self.DESC],
            "signed_amount": self.amounts(raw[self.AMOUNT], thousands=","),
            "raw_type": raw[self.TYPE],
        })
