"""Đọc một hoặc nhiều file sao kê thành một bảng giao dịch chuẩn duy nhất.

Luồng xử lý::

    file  ->  read_raw  ->  detect_parser  ->  parser.parse  ->  khử trùng trong file
                                                                       |
    nhiều file  ->  ghép lại  ->  khử trùng giữa các file  ->  sắp xếp theo thời gian
"""

from __future__ import annotations

import os
from collections.abc import Iterable
from datetime import datetime
from dataclasses import dataclass, field
from typing import IO, Union

import pandas as pd

from .errors import DataIntegrityError, UnknownFormatError
from .parsers import PARSERS, StatementParser
from .schema import conform, empty_frame

FileLike = Union[str, os.PathLike, IO]

# Hai dòng cùng mã tham chiếu là bản trùng CHỈ KHI các trường này giống hệt nhau.
_IDENTITY_FIELDS = ["timestamp", "amount", "direction", "description"]


@dataclass(frozen=True)
class FileReport:
    name: str
    source: str
    rows_read: int            # dòng dữ liệu trong file
    rows_skipped: int         # bỏ có chủ đích (giao dịch thất bại)
    duplicates_removed: int   # dòng trùng ngay trong file

    @property
    def transactions(self) -> int:
        return self.rows_read - self.rows_skipped - self.duplicates_removed


@dataclass(frozen=True)
class LoadResult:
    transactions: pd.DataFrame
    files: list[FileReport] = field(default_factory=list)
    cross_file_duplicates: int = 0   # trùng giữa các file, ví dụ hai lần xuất chồng kỳ

    def summary(self) -> str:
        lines = [f"{'File':<22}{'Nguồn':<7}{'Dòng':>6}{'Bỏ':>5}{'Trùng':>7}{'Giao dịch':>11}"]
        for f in self.files:
            lines.append(f"{f.name:<22}{f.source:<7}{f.rows_read:>6}{f.rows_skipped:>5}"
                         f"{f.duplicates_removed:>7}{f.transactions:>11}")
        if self.cross_file_duplicates:
            lines.append(f"Trùng giữa các file: {self.cross_file_duplicates}")
        lines.append(f"Tổng giao dịch: {len(self.transactions)}")
        return "\n".join(lines)


# --------------------------------------------------------------------------- đọc

_XLSX_MAGIC = b"PK\x03\x04"   # file .xlsx là một file zip
MAX_HEADER_SCAN = 60           # dòng tiêu đề phải nằm trong ngần này dòng đầu
# File .xlsx là zip: vài trăm KB có thể bung ra hàng GB ("bom zip"). Sao kê thật bung ra chỉ vài MB.
MAX_XLSX_UNZIPPED = 60 * 1024 * 1024
MAX_XLSX_ENTRIES = 400


def _is_excel(file: FileLike) -> bool:
    name = _file_name(file).lower()
    if name.endswith(".xls"):
        raise UnknownFormatError(
            f"{_file_name(file)}: file Excel đời cũ (.xls). Mở bằng Excel rồi lưu lại thành .xlsx nha."
        )
    if name.endswith((".xlsx", ".xlsm")):
        return True
    return _head(file) == _XLSX_MAGIC


def _head(file: FileLike, n: int = 4) -> bytes:
    """Vài byte đầu file, không làm lệch vị trí đọc."""
    if isinstance(file, (str, os.PathLike)):
        with open(file, "rb") as f:
            return f.read(n)
    if hasattr(file, "seek") and hasattr(file, "read"):
        pos = file.tell()
        head = file.read(n)
        file.seek(pos)
        return head if isinstance(head, bytes) else b""
    return b""


def _cell_text(value) -> str:
    """Ô Excel → chuỗi, để mọi nguồn đi chung một đường như CSV."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, datetime):
        return value.strftime("%d/%m/%Y %H:%M:%S")
    return str(value).strip()


def _check_zip(file: FileLike) -> None:
    """Đếm dung lượng sau khi giải nén TRƯỚC khi mở bằng openpyxl, để file độc không làm treo máy chủ."""
    import zipfile

    pos = file.tell() if hasattr(file, "tell") else None
    try:
        with zipfile.ZipFile(file) as z:
            infos = z.infolist()
    except zipfile.BadZipFile as exc:
        raise UnknownFormatError(f"{_file_name(file)}: file Excel bị hỏng, không mở được.") from exc
    finally:
        if pos is not None:
            file.seek(pos)
    if len(infos) > MAX_XLSX_ENTRIES or sum(i.file_size for i in infos) > MAX_XLSX_UNZIPPED:
        raise UnknownFormatError(
            f"{_file_name(file)}: file Excel quá lớn sau khi giải nén, không giống sao kê ngân hàng."
        )


def read_excel_raw(file: FileLike) -> pd.DataFrame:
    """Đọc sheet đầu tiên của file .xlsx thành DataFrame toàn chuỗi.

    Sao kê Excel của ngân hàng thường có phần đầu (tên ngân hàng, kỳ sao kê,
    số dư đầu kỳ) và phần cuối (tổng phát sinh, chữ ký) bọc quanh bảng giao
    dịch. Dòng tiêu đề được tìm bằng cách hỏi từng parser xem dòng nào khớp
    cột của nó. Những dòng sau tiêu đề mà không phải giao dịch do parser của
    nguồn đó tự nhận ra và bỏ.

    Chỉ số (index) của DataFrame được đặt sao cho ``line_no(index)`` đúng
    bằng số dòng khi mở file bằng Excel, để báo lỗi chỉ đúng chỗ.
    """
    try:
        from openpyxl import load_workbook   # chỉ cần khi có file Excel
    except ImportError as exc:
        raise UnknownFormatError(
            "Máy chưa cài thư viện đọc Excel (openpyxl). Chạy: pip install -r requirements.txt"
        ) from exc

    _check_zip(file)
    wb = load_workbook(file, read_only=True, data_only=True)
    try:
        ws = wb.worksheets[0]
        ws.reset_dimensions()   # vài ngân hàng (Techcombank) ghi sai kích thước bảng: đọc nhanh sẽ sót dòng nếu tin vào đó
        rows = [[_cell_text(c) for c in r] for r in ws.iter_rows(values_only=True)]
    finally:
        wb.close()

    for i, row in enumerate(rows[:MAX_HEADER_SCAN]):
        cells = [c for c in row if c]
        if cells and any(p.matches(cells) for p in PARSERS):
            break
    else:
        supported = ", ".join(p.display_name for p in PARSERS)
        raise UnknownFormatError(
            f"{_file_name(file)}: không tìm thấy dòng tiêu đề của sao kê nào. Hỗ trợ: {supported}."
        )

    header = rows[i]
    width = max(j for j, c in enumerate(header) if c) + 1
    columns = [c or f"_cot_{j + 1}" for j, c in enumerate(header[:width])]
    body = [(r + [""] * width)[:width] for r in rows[i + 1:]]
    return pd.DataFrame(body, columns=columns, index=range(i, i + len(body)), dtype=str)


def read_raw(file: FileLike) -> pd.DataFrame:
    """Đọc CSV (hoặc .xlsx) thành DataFrame mà MỌI ô đều là chuỗi đã cắt khoảng trắng.

    Để mọi thứ là chuỗi vì pandas tự đoán kiểu sẽ phá dữ liệu: ``1.500.000``
    thành lỗi hoặc thành số thực, mã tham chiếu có số 0 ở đầu mất số 0.
    Nhận cả đường dẫn lẫn đối tượng file — sau này giao diện web nhận file
    tải lên dưới dạng đối tượng file, không phải đường dẫn.
    """
    if _is_excel(file):
        return read_excel_raw(file)
    if _head(file) == b"%PDF":
        raise UnknownFormatError(
            f"{_file_name(file)}: chưa đọc được file PDF. Tải sao kê dạng Excel (.xlsx) từ app / web ngân hàng nha."
        )
    try:
        df = pd.read_csv(file, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    except UnicodeDecodeError as exc:   # ảnh, file Word…: không phải CSV chữ
        raise UnknownFormatError(f"{_file_name(file)}: không phải file sao kê CSV hay Excel.") from exc
    # utf-8-sig đã bỏ BOM khi đọc từ đĩa; vẫn bỏ thêm lần nữa cho trường hợp đọc từ chuỗi.
    df.columns = [str(c).replace("﻿", "").strip() for c in df.columns]
    for col in df.columns:
        df[col] = df[col].str.strip()
    return df


def detect_parser(columns: Iterable[str]) -> type[StatementParser]:
    """Nhận diện nguồn từ tên cột — người dùng không phải tự chọn ngân hàng."""
    cols = list(columns)
    hits = [p for p in PARSERS if p.matches(cols)]
    if len(hits) == 1:
        return hits[0]
    if not hits:
        supported = ", ".join(p.display_name for p in PARSERS)
        raise UnknownFormatError(
            f"Không nhận ra định dạng sao kê. Cột trong file: {cols}. Hỗ trợ: {supported}."
        )
    raise UnknownFormatError(f"File khớp với nhiều định dạng: {[p.display_name for p in hits]}")


def _file_name(file: FileLike) -> str:
    if isinstance(file, (str, os.PathLike)):
        return os.path.basename(os.fspath(file))
    return os.path.basename(getattr(file, "name", "") or "<tải lên>")


# ------------------------------------------------------------------- khử trùng

def drop_duplicate_records(df: pd.DataFrame) -> tuple[pd.DataFrame, int]:
    """Bỏ bản ghi trùng theo ``txn_id``, giữ bản xuất hiện đầu tiên.

    Khử trùng theo mã tham chiếu chứ KHÔNG theo bộ (ngày, số tiền, mô tả):
    hai ly cà phê cùng quán, cùng giá, cùng ngày là hai giao dịch thật có
    nội dung giống hệt nhau — khử theo nội dung sẽ xoá mất một ly.

    Ngược lại, cùng mã tham chiếu mà nội dung khác nhau thì không phải bản
    trùng mà là dữ liệu mâu thuẫn: báo lỗi thay vì chọn bừa một bản.
    """
    dup = df.duplicated("txn_id", keep=False)
    if dup.any():
        variants = df.loc[dup].groupby("txn_id")[_IDENTITY_FIELDS].nunique(dropna=False)
        conflicts = variants[(variants > 1).any(axis=1)]
        if not conflicts.empty:
            sample = ", ".join(conflicts.index[:5])
            raise DataIntegrityError(
                f"{len(conflicts)} mã tham chiếu xuất hiện nhiều lần với nội dung khác nhau: {sample}"
            )
    out = df.drop_duplicates("txn_id", keep="first").reset_index(drop=True)
    return out, len(df) - len(out)


# ------------------------------------------------------------------- công khai

def load_statement(file: FileLike, *, dedup: bool = True) -> tuple[pd.DataFrame, FileReport]:
    """Đọc một file sao kê bất kỳ trong các nguồn được hỗ trợ."""
    raw = read_raw(file)
    parser = detect_parser(raw.columns)()
    result = parser.parse(raw)
    frame, removed = drop_duplicate_records(result.frame) if dedup else (result.frame, 0)
    report = FileReport(
        name=_file_name(file),
        source=parser.source,
        rows_read=result.rows_read,
        rows_skipped=result.rows_skipped,
        duplicates_removed=removed,
    )
    return frame, report


def load_statements(files: Iterable[FileLike], *, dedup: bool = True) -> LoadResult:
    """Đọc nhiều file, ghép thành một bảng, sắp xếp theo thời gian.

    Giao dịch của nguồn không có giờ (``has_time = False``) mang giờ 00:00
    nên đứng đầu ngày; thứ tự giữa các nguồn trong cùng một ngày vì thế
    không mang ý nghĩa thời gian. Thứ tự gốc trong từng file vẫn còn ở
    cột ``row_no``.
    """
    frames, reports = [], []
    for file in files:
        frame, report = load_statement(file, dedup=dedup)
        frames.append(frame)
        reports.append(report)

    if not frames:
        return LoadResult(empty_frame())

    combined = conform(pd.concat(frames, ignore_index=True))
    cross = 0
    if dedup:
        combined, cross = drop_duplicate_records(combined)

    combined = combined.sort_values(["timestamp", "source", "row_no"], kind="stable")
    return LoadResult(combined.reset_index(drop=True), reports, cross)
