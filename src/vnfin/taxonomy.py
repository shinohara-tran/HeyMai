"""Danh mục thu chi: hai tầng NHÓM → DANH MỤC.

Nhóm do hệ thống quy định và người dùng không sửa được, vì cách tính tiền phụ
thuộc vào nó:

    chi_tieu     tiền tiêu đi — cộng vào tổng chi tiêu
    tich_luy     tiết kiệm, đầu tư — rời tài khoản nhưng vẫn là tiền của mình
    tien_vao     lương, thu nhập phụ, hoàn tiền
    luan_chuyen  tiền chuyển giữa các tài khoản của chính mình, hoặc cho vay / được trả lại — không tính vào đâu cả

Danh mục nằm trong file ``data/taxonomy.csv``, không viết cứng trong code.
Người dùng được thêm danh mục, nhưng chỉ vào một nhóm có sẵn: nếu cho tạo
nhóm tuỳ ý, hệ thống không biết khoản đó có tính vào chi tiêu hay không.

Hai nhãn đi kèm mỗi giao dịch KHÔNG nằm ở đây:
  * thiết yếu / tuỳ ý — mặc định theo danh mục (cột ``thiet_yeu``), người dùng chỉnh được
  * cố định / linh hoạt — do mô-đun phát hiện định kỳ tự nhận ra từ hành vi,
    không gán theo danh mục (Netflix là giải trí nhưng trừ tiền đều mỗi tháng)
"""

from __future__ import annotations

import re
from importlib import resources

import pandas as pd

from .errors import VnfinError

SPENDING = "chi_tieu"
SAVING = "tich_luy"
INCOME = "tien_vao"
INTERNAL = "luan_chuyen"
GROUPS = (SPENDING, SAVING, INCOME, INTERNAL)

#: Danh mục đặc biệt mà các mô-đun khác dựa vào — không được xoá khỏi file.
UNKNOWN_OUT = "chua_ro_chi"
UNKNOWN_IN = "chua_ro_thu"
TRANSFER = "tu_chuyen"
REQUIRED = {UNKNOWN_OUT: SPENDING, UNKNOWN_IN: INCOME, TRANSFER: INTERNAL}

_CODE = re.compile(r"[a-z][a-z0-9_]*")
_ESSENTIAL = {"co", "khong", ""}


class TaxonomyError(VnfinError):
    """File danh mục không hợp lệ, hoặc thêm danh mục sai quy tắc."""


def load_taxonomy(path=None) -> pd.DataFrame:
    """Đọc và kiểm tra bảng danh mục. Mặc định đọc file đi kèm package."""
    if path is None:
        with resources.files("vnfin").joinpath("data/taxonomy.csv").open(encoding="utf-8") as f:
            tax = pd.read_csv(f, dtype=str, keep_default_na=False)
    else:
        tax = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    validate_taxonomy(tax)
    return tax


def validate_taxonomy(tax: pd.DataFrame) -> None:
    """Dừng lại với thông báo rõ ràng nếu bảng danh mục sai ở bất kỳ đâu."""
    missing = {"ma", "ten", "nhom", "thiet_yeu"} - set(tax.columns)
    if missing:
        raise TaxonomyError(f"bảng danh mục thiếu cột {sorted(missing)}")

    dup = tax["ma"][tax["ma"].duplicated()]
    if not dup.empty:
        raise TaxonomyError(f"mã danh mục bị trùng: {sorted(set(dup))}")

    for row in tax.itertuples(index=False):
        if not _CODE.fullmatch(row.ma):
            raise TaxonomyError(f"mã '{row.ma}' không hợp lệ — chỉ dùng chữ thường, số và dấu _")
        if row.nhom not in GROUPS:
            raise TaxonomyError(f"danh mục '{row.ma}' thuộc nhóm lạ '{row.nhom}', phải là một trong {GROUPS}")
        if row.thiet_yeu not in _ESSENTIAL:
            raise TaxonomyError(f"danh mục '{row.ma}': thiet_yeu phải là 'co', 'khong' hoặc để trống")
        if row.thiet_yeu and row.nhom != SPENDING:
            raise TaxonomyError(f"danh mục '{row.ma}' không thuộc nhóm chi tiêu nên không có nhãn thiết yếu")

    groups = dict(zip(tax["ma"], tax["nhom"]))
    for code, group in REQUIRED.items():
        if groups.get(code) != group:
            raise TaxonomyError(f"thiếu danh mục bắt buộc '{code}' (nhóm {group})")


def add_category(tax: pd.DataFrame, ma: str, ten: str, nhom: str, thiet_yeu: str = "") -> pd.DataFrame:
    """Thêm một danh mục do người dùng tạo. Chỉ được thêm vào nhóm có sẵn.

    >>> tax = add_category(load_taxonomy(), "nuoi_meo", "Nuôi mèo", "chi_tieu", "khong")
    """
    if nhom not in GROUPS:
        raise TaxonomyError(
            f"không tạo được nhóm mới '{nhom}' — chỉ thêm danh mục vào một trong các nhóm {GROUPS}"
        )
    new = pd.concat([tax, pd.DataFrame([{"ma": ma, "ten": ten, "nhom": nhom, "thiet_yeu": thiet_yeu}])],
                    ignore_index=True)
    validate_taxonomy(new)
    return new


def group_of(categories: pd.Series, tax: pd.DataFrame | None = None) -> pd.Series:
    """Nhóm của từng danh mục. Mã không có trong bảng thì trả về <NA>."""
    tax = load_taxonomy() if tax is None else tax
    return categories.map(dict(zip(tax["ma"], tax["nhom"]))).astype("string")
