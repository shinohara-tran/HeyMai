"""Parser cho từng nguồn sao kê. Thêm nguồn mới: viết lớp con rồi thêm vào ``PARSERS``."""

from .base import ParseResult, StatementParser
from .bidv import BIDVParser
from .mbbank import MBBankParser
from .momo import MomoParser
from .momo_app import MomoAppParser
from .techcombank import TechcombankParser
from .techcombank_sophu import TechcombankSoPhuParser
from .vietcombank import VietcombankParser
from .vietcombank_app import VietcombankAppParser

PARSERS: tuple[type[StatementParser], ...] = (VietcombankParser, TechcombankParser, MomoParser, MBBankParser,
                                              BIDVParser, TechcombankSoPhuParser, MomoAppParser,
                                              VietcombankAppParser)

__all__ = [
    "PARSERS",
    "ParseResult",
    "StatementParser",
    "VietcombankParser",
    "TechcombankParser",
    "MomoParser",
    "MomoAppParser",
    "MBBankParser",
    "BIDVParser",
    "TechcombankSoPhuParser",
    "VietcombankAppParser",
]
