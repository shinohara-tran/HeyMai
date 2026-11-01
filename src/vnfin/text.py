"""Chuẩn hoá văn bản mô tả giao dịch để so khớp.

Dùng chung cho các mô-đun cần đọc mô tả (ghép cặp tự chuyển, phân loại danh mục).
Parser KHÔNG gọi hàm này: mô tả gốc vẫn được giữ nguyên trong bảng giao dịch.
"""

from __future__ import annotations

import re
import unicodedata

_SPACES = re.compile(r"\s+")


def normalize_text(text: str) -> str:
    """Bỏ dấu tiếng Việt, viết hoa, gộp khoảng trắng.

    ``"Nạp tiền từ  Vietcombank"`` -> ``"NAP TIEN TU VIETCOMBANK"``

    Sao kê Việt Nam lúc có dấu lúc không, lúc hoa lúc thường (MoMo viết hoa
    chữ cái đầu mỗi từ). Đưa về một dạng duy nhất thì mới so khớp được.
    """
    # "đ" không tách được thành "d" + dấu theo Unicode, phải đổi tay.
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return _SPACES.sub(" ", text).strip().upper()


def has_phrase(normalized_text: str, normalized_phrase: str) -> bool:
    """Cụm từ có xuất hiện như một từ trọn vẹn không.

    ``has_phrase("NAP VI MOMO", "MOMO")`` đúng, nhưng
    ``has_phrase("MOMOSHOP", "MOMO")`` sai — tránh khớp nhầm một phần từ.
    """
    return re.search(rf"\b{re.escape(normalized_phrase)}\b", normalized_text) is not None
