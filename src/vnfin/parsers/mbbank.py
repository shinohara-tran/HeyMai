"""Parser sao kê MB Bank (file .xlsx tải từ app / web MB).

Đặc điểm định dạng (sao kê "Sổ phụ chi tiết kiêm báo nợ/báo có"):
  * Bảng giao dịch nằm giữa phần đầu (kỳ sao kê, số dư đầu kỳ) và phần cuối
    (tổng phát sinh, số dư cuối kỳ, dòng "chứng từ được xuất tự động").
    Ngay sau dòng tiêu đề tiếng Việt là một dòng tiêu đề tiếng Anh.
  * Hai cột ``Phát sinh nợ`` / ``Phát sinh có``, dấu phẩy phân cách nghìn.
  * Ngày giao dịch có giờ: ``dd/mm/yyyy HH:MM:SS``. Ngày hạch toán có thể
    muộn hơn (giao dịch ngoài giờ) — dùng ngày giao dịch.
  * Có cột số dư luỹ kế — dùng để tự kiểm tra parser.
  * Có cột người nhận / người chuyển và ngân hàng đối tác: thứ mà mô tả
    không nói được (chuyển khoản cho cá nhân, quét QR quán xá).
  * Mô tả bị ngắt dòng cứng rồi nối bằng dấu cách, nên có thể đứt giữa từ:
    ``TRAN MINH HOA NG``. Giữ nguyên, không đoán cách nối lại.
  * Một số bút toán ghi hai dòng chung một mã (phí dịch vụ + thuế), số tiền
    khác nhau. Mã của dòng thứ hai trở đi được thêm hậu tố ``#2``, ``#3``.
"""

from __future__ import annotations

import pandas as pd

from ..errors import StatementFormatError
from .base import StatementParser, line_no

# Dòng trong bảng nhưng không phải giao dịch, nhận diện bằng chữ đầu ô đầu tiên.
_NON_DATA_PREFIXES = ("Transaction date", "Tổng phát sinh", "Số dư cuối kỳ", "Chứng từ này")


class MBBankParser(StatementParser):
    source = "MB"
    display_name = "MB Bank"
    has_time = True

    DATE = "Ngày giao dịch"
    REF = "Số bút toán"
    DEBIT = "Phát sinh nợ"
    CREDIT = "Phát sinh có"
    BALANCE = "Số dư lũy kế"
    DESC = "Nội dung"
    PARTY = "Đơn vị thụ hưởng/ Đơn vị chuyển"
    BANK = "Ngân hàng đối tác"
    required_columns = frozenset({DATE, REF, DEBIT, CREDIT, BALANCE, DESC})

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        blank = raw.eq("").all(axis=1)
        known = raw[self.DATE].str.startswith(_NON_DATA_PREFIXES)
        return blank | known

    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        has_debit = raw[self.DEBIT].ne("")
        has_credit = raw[self.CREDIT].ne("")
        for mask, problem in ((has_debit & has_credit, "có cả Phát sinh nợ lẫn Phát sinh có"),
                              (~has_debit & ~has_credit, "trống cả Phát sinh nợ lẫn Phát sinh có")):
            if mask.any():
                raise StatementFormatError(f"{self.display_name}: dòng {line_no(mask.idxmax())} {problem}")

        debit = self.amounts(raw[self.DEBIT].where(has_debit, "0"), thousands=",")
        credit = self.amounts(raw[self.CREDIT].where(has_credit, "0"), thousands=",")
        negative = (debit < 0) | (credit < 0)
        if negative.any():
            raise StatementFormatError(f"{self.display_name}: dòng {line_no(negative.idxmax())} có số tiền âm")

        desc = raw[self.DESC].str.replace(r"\s+", " ", regex=True)
        party = raw[self.PARTY].str.strip() if self.PARTY in raw.columns else pd.Series("", index=raw.index)
        bank = raw[self.BANK].str.strip() if self.BANK in raw.columns else pd.Series("", index=raw.index)

        out = pd.DataFrame({
            "ref": raw[self.REF],
            "timestamp": self.dates(raw[self.DATE], "%d/%m/%Y %H:%M:%S"),
            "description": desc,
            "signed_amount": credit - debit,
            "balance_after": self.amounts(raw[self.BALANCE], thousands=","),
            "counterparty": party.where(party.ne(""), pd.NA),
            "counterparty_bank": bank.where(bank.ne(""), pd.NA),
        })
        out["ref"] = self._unique_refs(out)
        return out

    @staticmethod
    def _unique_refs(df: pd.DataFrame) -> pd.Series:
        """Cùng mã, khác nội dung → thêm hậu tố theo thứ tự xuất hiện.

        Cùng mã, nội dung giống hệt → giữ nguyên mã để bước khử trùng bỏ bản lặp.
        Vì hậu tố tính theo thứ tự trong file, hai lần xuất chồng kỳ cho ra
        cùng mã, nên khử trùng giữa các file vẫn đúng.
        """
        content = (df["timestamp"].astype(str) + "|" + df["signed_amount"].astype(str) + "|" + df["description"])
        refs = df["ref"].copy()
        for ref, idx in df.groupby("ref").groups.items():
            if len(idx) < 2:
                continue
            seen: list[str] = []
            for i in idx:
                c = content[i]
                if c not in seen:
                    seen.append(c)
                k = seen.index(c) + 1
                if k > 1:
                    refs[i] = f"{ref}#{k}"
        return refs
