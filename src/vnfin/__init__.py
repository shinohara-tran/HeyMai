"""vnfin — phân tích hành vi tài chính cá nhân từ sao kê ngân hàng Việt Nam."""

from .checks import ReconcileResult, reconcile_balance
from .errors import (
    AmountParseError,
    DataIntegrityError,
    StatementFormatError,
    UnknownFormatError,
    VnfinError,
)
from .loader import FileReport, LoadResult, detect_parser, load_statement, load_statements
from .money import parse_vnd

__version__ = "0.2.0"

__all__ = [
    "AmountParseError",
    "DataIntegrityError",
    "FileReport",
    "LoadResult",
    "ReconcileResult",
    "StatementFormatError",
    "UnknownFormatError",
    "VnfinError",
    "detect_parser",
    "load_statement",
    "load_statements",
    "parse_vnd",
    "reconcile_balance",
]
