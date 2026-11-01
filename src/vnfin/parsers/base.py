"""Lớp cơ sở cho mọi parser sao kê.

Mỗi parser con chỉ cần khai báo tên cột của nguồn và viết ``_parse`` để đọc
ngày, số tiền, mô tả. Mọi việc chung — kiểm tra cột, kiểm tra mã tham chiếu,
tính chiều giao dịch, ép về schema chuẩn — nằm ở đây, viết một lần.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from typing import ClassVar

import pandas as pd

from ..errors import AmountParseError, StatementFormatError
from ..money import parse_vnd
from ..schema import CREDIT, DEBIT, conform, empty_frame


@dataclass(frozen=True)
class ParseResult:
    frame: pd.DataFrame   # đúng schema chuẩn
    rows_read: int        # số dòng dữ liệu trong file (không tính tiêu đề)
    rows_skipped: int     # số dòng bỏ có chủ đích, ví dụ giao dịch thất bại


def line_no(row_index: int) -> int:
    """Số dòng như khi mở file bằng trình soạn thảo: dòng 1 là tiêu đề."""
    return int(row_index) + 2


class StatementParser(ABC):
    source: ClassVar[str]                    # mã nguồn ngắn: VCB, TCB, MOMO
    display_name: ClassVar[str]              # tên hiển thị trong thông báo lỗi
    required_columns: ClassVar[frozenset[str]]
    has_time: ClassVar[bool]                 # nguồn có ghi giờ giao dịch không

    # ------------------------------------------------------------------ nhận diện
    @classmethod
    def matches(cls, columns: Iterable[str]) -> bool:
        """File có đủ các cột đặc trưng của nguồn này không."""
        return cls.required_columns.issubset(set(columns))

    # ---------------------------------------------------------------------- đọc
    def parse(self, raw: pd.DataFrame) -> ParseResult:
        """Đọc DataFrame thô (mọi ô là chuỗi) thành DataFrame đúng schema chuẩn."""
        missing = self.required_columns - set(raw.columns)
        if missing:
            raise StatementFormatError(f"{self.display_name}: thiếu cột {sorted(missing)}")

        raw = raw[~self.non_data_rows(raw)]
        kept, skipped = self.filter_rows(raw)
        if kept.empty:
            return ParseResult(empty_frame(), len(raw), skipped)

        parsed = self._parse(kept)

        empty_ref = parsed["ref"].eq("")
        if empty_ref.any():
            # Khử trùng dựa vào mã tham chiếu, nên thiếu mã là không thể làm an toàn.
            raise StatementFormatError(
                f"{self.display_name}: dòng {line_no(empty_ref.idxmax())} thiếu mã tham chiếu"
            )

        signed = parsed["signed_amount"]
        parsed["source"] = self.source
        parsed["txn_id"] = self.source + ":" + parsed["ref"]
        parsed["row_no"] = kept.index
        parsed["has_time"] = self.has_time
        parsed["amount"] = signed.abs()
        parsed["direction"] = signed.map(lambda v: DEBIT if v < 0 else CREDIT)
        parsed["description"] = parsed["description"].str.strip()

        return ParseResult(conform(parsed).reset_index(drop=True), len(raw), skipped)

    def non_data_rows(self, raw: pd.DataFrame) -> pd.Series:
        """Dòng nằm trong bảng nhưng không phải giao dịch: tiêu đề tiếng Anh, dòng tổng,
        số dư cuối kỳ… (sao kê Excel). Không tính vào số dòng đọc. Mặc định: không có."""
        return pd.Series(False, index=raw.index)

    def filter_rows(self, raw: pd.DataFrame) -> tuple[pd.DataFrame, int]:
        """Bỏ những dòng không phải giao dịch đã thực hiện. Mặc định giữ tất cả."""
        return raw, 0

    @abstractmethod
    def _parse(self, raw: pd.DataFrame) -> pd.DataFrame:
        """Trả về DataFrame cùng index với ``raw``, có ít nhất các cột:
        ``ref``, ``timestamp``, ``description``, ``signed_amount``;
        tuỳ nguồn có thêm ``balance_after``, ``raw_type``.
        """

    # ------------------------------------------------------------- công cụ chung
    def amounts(self, series: pd.Series, *, thousands: str) -> pd.Series:
        """Đọc cả cột số tiền; lỗi ở dòng nào thì báo đúng dòng đó."""
        return self._map_rows(series, lambda s: parse_vnd(s, thousands=thousands))

    def dates(self, series: pd.Series, fmt: str) -> pd.Series:
        """Đọc cả cột ngày với định dạng KHAI BÁO SẴN, không để pandas tự đoán.

        Tự đoán là nguy hiểm với dữ liệu Việt Nam: pandas mặc định đọc tháng
        trước ngày, nên "05/10/2025" thành 10 tháng 5. Ngày từ 13 trở đi thì
        báo lỗi, còn ngày 1 đến 12 thì bị đảo ngầm — dữ liệu sai một nửa mà
        không có lỗi nào hiện ra.
        """
        ts = pd.to_datetime(series, format=fmt, errors="coerce")
        bad = ts.isna()
        if bad.any():
            idx = bad.idxmax()
            raise StatementFormatError(
                f"{self.display_name}: dòng {line_no(idx)}, cột '{series.name}': "
                f"{series[idx]!r} không đúng định dạng ngày {fmt}"
            )
        return ts

    def _map_rows(self, series: pd.Series, fn: Callable[[str], int]) -> pd.Series:
        values = {}
        for idx, value in series.items():
            try:
                values[idx] = fn(value)
            except AmountParseError as exc:
                raise StatementFormatError(
                    f"{self.display_name}: dòng {line_no(idx)}, cột '{series.name}': {exc}"
                ) from exc
        return pd.Series(values, index=series.index, dtype="Int64")
