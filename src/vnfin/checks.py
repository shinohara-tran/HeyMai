"""Kiểm tra chéo kết quả parse bằng chính dữ liệu trong file."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class ReconcileResult:
    rows: int
    matched: int
    opening_balance: int     # số dư đầu kỳ suy ra từ dòng đầu tiên
    closing_balance: int     # số dư sau dòng cuối cùng theo file
    mismatches: pd.DataFrame

    @property
    def ok(self) -> bool:
        return self.matched == self.rows


def reconcile_balance(df: pd.DataFrame) -> ReconcileResult:
    """Cộng dồn số tiền từng dòng rồi so với cột số dư mà ngân hàng ghi.

    Đây là phép thử mạnh nhất cho parser: chỉ cần đọc sai MỘT số tiền
    (sai dấu, sai dấu phân cách, sót một dòng, thừa một dòng trùng) thì
    mọi dòng từ đó trở đi đều lệch số dư.

    Số dư đầu kỳ được suy ra bằng ``số dư dòng đầu - số tiền dòng đầu``,
    tức là giả định dòng đầu tiên đúng. Nếu chính dòng đầu sai thì mọi dòng
    đều lệch — vẫn bị phát hiện, chỉ là không chỉ ra được dòng nào.

    Chỉ dùng cho MỘT nguồn có cột số dư, theo đúng thứ tự dòng trong file
    (cột ``row_no``) chứ không theo thời gian: Vietcombank không ghi giờ nên
    thứ tự trong ngày chỉ còn nằm ở thứ tự dòng.
    """
    if df.empty:
        raise ValueError("không có giao dịch nào để đối chiếu")
    if df["source"].nunique() != 1:
        raise ValueError("chỉ đối chiếu từng nguồn một")
    if df["balance_after"].isna().any():
        raise ValueError(f"nguồn {df['source'].iat[0]} không có cột số dư để đối chiếu")

    d = df.sort_values("row_no", kind="stable").reset_index(drop=True)
    opening = int(d.at[0, "balance_after"]) - int(d.at[0, "signed_amount"])
    expected = opening + d["signed_amount"].cumsum()
    diff = d["balance_after"] - expected
    bad = diff.ne(0)

    mismatches = d.loc[bad, ["row_no", "ref", "description", "signed_amount", "balance_after"]].copy()
    mismatches["expected_balance"] = expected[bad]
    mismatches["difference"] = diff[bad]

    return ReconcileResult(
        rows=len(d),
        matched=int((~bad).sum()),
        opening_balance=opening,
        closing_balance=int(d["balance_after"].iat[-1]),
        mismatches=mismatches.reset_index(drop=True),
    )
