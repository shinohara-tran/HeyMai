"""Parser lịch sử giao dịch MoMo xuất từ app (file .xlsx "Lịch sử giao dịch").

Đặc điểm định dạng (đo trên 2 file thật, 10/2026):
  * Một bảng, dòng đầu là tiêu đề: STT, Thời gian, Mã giao dịch, Loại giao dịch,
    Tài khoản chuyển, Tên định danh Tài khoản chuyển, Tài khoản nhận,
    Tên định danh Tài khoản nhận, Số Tiền, Số Dư Sau giao dịch, Trạng Thái GD.
    Hai cột "Tên định danh" có xuống dòng trong tiêu đề nên tìm theo chữ đầu.
  * Dòng mới nhất ở trên. Ngày giờ ``dd/mm/yyyy HH:MM:SS``.
  * Số tiền là số nguyên có dấu: âm = tiền ra khỏi ví, dương = tiền vào.
  * "Loại giao dịch" là mô tả đọc được: "Thanh toán cho …", "Chuyển đến …", "Nhận từ …".
  * Túi Thần Tài (ví sinh lời trong MoMo): mỗi lần nạp có HAI dòng cùng lúc, một dòng
    ví trừ tiền, một dòng "momo_root" cộng vào túi (số dư của túi, không phải của ví).
    Dòng thứ hai chỉ là mặt kia của cùng một lần chuyển, nên bỏ để không đếm hai lần.
    "Tiền lời Túi Thần Tài" là lãi cộng vào túi: giữ, là tiền vào.
  * Vì số dư lẫn giữa ví và túi, không đưa cột số dư vào (đối chiếu số dư sẽ lệch).
"""

from __future__ import annotations

import pandas as pd

from .base import StatementParser
from .mbbank import MBBankParser

_SUCCESS = {"thành công", "thanh cong"}
_ROOT = "momo_root"


class MomoAppParser(StatementParser):
    source = "MOMO"
    display_name = "MoMo (xuất từ app)"
    has_time = True

    TIME = "Thời gian"
    REF = "Mã giao dịch"
    TYPE = "Loại giao dịch"
    FROM = "Tài khoản chuyển"
    TO = "Tài khoản nhận"
    AMOUNT = "Số Tiền"
    STATUS = "Trạng Thái GD"
    required_columns = frozenset({TIME, REF, TYPE, FROM, TO, AMOUNT, STATUS})

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        return raw[[self.TIME, self.REF, self.AMOUNT]].eq("").all(axis=1)

    def filter_rows(self, raw: pd.DataFrame) -> tuple[pd.DataFrame, int]:
        """Bỏ giao dịch không thành công và dòng "túi nhận tiền từ ví" (mặt kia của lần nạp Túi Thần Tài)."""
        ok = raw[self.STATUS].str.lower().isin(_SUCCESS)
        mirror = raw[self.FROM].eq(_ROOT) & raw[self.TYPE].str.startswith("Nạp tiền vào Túi Thần Tài")
        keep = ok & ~mirror
        return raw[keep], int((~keep).sum())

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        names = [c for c in raw.columns if c.startswith("Tên định danh")]
        from_name, to_name = (raw[names[0]], raw[names[1]]) if len(names) >= 2 else (None, None)
        signed = self.amounts(raw[self.AMOUNT], thousands=",")
        out = pd.DataFrame({
            "ref": raw[self.REF],
            "timestamp": self.dates(raw[self.TIME], "%d/%m/%Y %H:%M:%S"),
            "description": raw[self.TYPE].str.replace(r"\s+", " ", regex=True),
            "signed_amount": signed,
            "raw_type": raw[self.TYPE],
        })
        if from_name is not None:
            # người bên kia: tiền ra thì là người nhận, tiền vào thì là người chuyển
            party = to_name.where(signed < 0, from_name).str.strip()
            out["counterparty"] = party.where(party.ne(""), pd.NA)
        out["ref"] = MBBankParser._unique_refs(out)
        return out
