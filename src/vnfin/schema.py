"""Schema chuẩn: mọi parser đều trả về đúng các cột này, đúng thứ tự, đúng kiểu.

Các mô-đun phía sau (ghép cặp tự chuyển, phân loại, định kỳ, dự báo) chỉ làm
việc với schema này, không bao giờ đọc thẳng file của ngân hàng. Thêm một
ngân hàng mới chỉ cần viết thêm một parser trả về đúng schema.
"""

from __future__ import annotations

import pandas as pd

DEBIT = "debit"    # tiền ra khỏi tài khoản
CREDIT = "credit"  # tiền vào tài khoản

#: tên cột -> (kiểu dữ liệu, mô tả)
COLUMNS: dict[str, tuple[str, str]] = {
    "txn_id":        ("string",  "<nguồn>:<mã tham chiếu>, duy nhất trên toàn hệ thống"),
    "source":        ("string",  "VCB | TCB | MOMO | MB | BIDV"),
    "ref":           ("string",  "mã tham chiếu gốc của ngân hàng / ví"),
    "row_no":        ("Int64",   "vị trí dòng trong file gốc, tính từ 0 (dòng tiêu đề không tính)"),
    "timestamp":     ("datetime", "thời điểm giao dịch; nguồn không có giờ thì để 00:00"),
    "has_time":      ("boolean", "False nếu nguồn không ghi giờ — 00:00 khi đó là giả, không phải nửa đêm"),
    "description":   ("string",  "mô tả gốc, chỉ cắt khoảng trắng hai đầu, chưa làm sạch"),
    "amount":        ("Int64",   "số tiền, luôn dương, đơn vị đồng"),
    "direction":     ("string",  "debit (tiền ra) | credit (tiền vào)"),
    "signed_amount": ("Int64",   "số tiền có dấu: âm nếu tiền ra"),
    "balance_after": ("Int64",   "số dư sau giao dịch; chỉ có ở nguồn có cột số dư"),
    "raw_type":      ("string",  "loại giao dịch gốc nếu nguồn có ghi (MoMo)"),
    "counterparty":  ("string",  "người nhận / người chuyển nếu sao kê có cột riêng (MB Bank)"),
    "counterparty_bank": ("string", "ngân hàng của người nhận / người chuyển, nếu sao kê có ghi"),
}

COLUMN_NAMES: list[str] = list(COLUMNS)


def conform(df: pd.DataFrame) -> pd.DataFrame:
    """Đưa một DataFrame về đúng schema: đủ cột, đúng thứ tự, đúng kiểu.

    Cột tuỳ chọn mà nguồn không có (ví dụ ``balance_after`` của MoMo) được
    thêm vào với giá trị rỗng. Cột thừa bị bỏ.
    """
    out = pd.DataFrame(index=df.index)
    for name, (dtype, _desc) in COLUMNS.items():
        col = df[name] if name in df.columns else pd.Series(pd.NA, index=df.index)
        if dtype == "datetime":
            out[name] = pd.to_datetime(col)
        else:
            out[name] = col.astype(dtype)
    return out


def empty_frame() -> pd.DataFrame:
    """DataFrame rỗng nhưng đúng schema."""
    return conform(pd.DataFrame({name: [] for name in COLUMN_NAMES}))
