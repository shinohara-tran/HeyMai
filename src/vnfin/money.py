"""Đọc số tiền VND từ chuỗi trong sao kê."""

from __future__ import annotations

import re

from .errors import AmountParseError

_SUFFIX = re.compile(r"(?:vnđ|vnd|đ|d)$", re.IGNORECASE)
_DIGITS = re.compile(r"\d+")
# Có dấu phân cách thì phải đúng nhóm 3 chữ số: "1.500.000" hợp lệ, "1.50" thì không.
_GROUPED = {sep: re.compile(rf"\d{{1,3}}(?:{re.escape(sep)}\d{{3}})+") for sep in (".", ",")}


def parse_vnd(raw: object, *, thousands: str) -> int:
    """Chuyển chuỗi số tiền VND thành số nguyên đồng, giữ dấu.

    Ví dụ::

        parse_vnd("-1.692.000", thousands=".")   # -1692000   (Vietcombank)
        parse_vnd("78,000", thousands=",")       #    78000   (Techcombank)
        parse_vnd("+1,500,000d", thousands=",")  #  1500000   (MoMo)

    ``thousands`` là dấu phân cách hàng nghìn của nguồn, BẮT BUỘC truyền vào
    thay vì để hàm tự đoán. Lý do: "1.500" là một nghìn năm trăm đồng theo kiểu
    Việt Nam nhưng là một phẩy năm theo kiểu Anh. Đoán sai thì số tiền lệch
    nghìn lần mà không có lỗi nào được báo.

    Vì VND không có phần thập phân, mọi chuỗi còn sót lại thứ gì ngoài chữ số
    và dấu phân cách đúng nhóm 3 đều bị từ chối, kể cả khi truyền nhầm dấu
    phân cách: thà báo lỗi còn hơn trả về một con số sai.
    """
    if thousands not in _GROUPED:
        raise ValueError(f"thousands phải là '.' hoặc ',' — nhận {thousands!r}")
    if raw is None:
        raise AmountParseError("thiếu số tiền")

    s = str(raw).strip().replace(" ", "").replace(" ", "")
    s = _SUFFIX.sub("", s)

    sign = 1
    if s[:1] in ("+", "-"):
        sign = -1 if s[0] == "-" else 1
        s = s[1:]

    if thousands in s:
        if not _GROUPED[thousands].fullmatch(s):
            raise AmountParseError(
                f"số tiền {raw!r} không đúng định dạng nhóm 3 chữ số với dấu {thousands!r}"
            )
        s = s.replace(thousands, "")
    elif not _DIGITS.fullmatch(s):
        raise AmountParseError(f"không đọc được số tiền {raw!r} (phân cách nghìn: {thousands!r})")

    return sign * int(s)
