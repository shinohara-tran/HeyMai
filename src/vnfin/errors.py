"""Các loại lỗi của package.

Nguyên tắc chung: gặp dữ liệu không chắc chắn thì DỪNG và báo rõ chỗ sai,
không bỏ qua dòng lỗi một cách âm thầm. Với dữ liệu tài chính, một dòng bị
bỏ qua lặng lẽ nghĩa là một con số tổng sai mà không ai biết.
"""


class VnfinError(Exception):
    """Lỗi gốc của package."""


class AmountParseError(VnfinError, ValueError):
    """Chuỗi số tiền không đọc được theo định dạng đã khai báo."""


class StatementFormatError(VnfinError):
    """File không đúng định dạng của nguồn: thiếu cột, sai kiểu ngày, sai số tiền..."""


class UnknownFormatError(StatementFormatError):
    """Không nhận ra file thuộc ngân hàng hay ví nào."""


class DataIntegrityError(VnfinError):
    """Dữ liệu tự mâu thuẫn, ví dụ cùng một mã tham chiếu nhưng hai số tiền khác nhau."""
