from __future__ import annotations

import io
from pathlib import Path

import pytest

SAMPLES = Path(__file__).resolve().parents[1] / "data" / "samples"

VCB_HEADER = "Ngay giao dich,So tham chieu,Mo ta,So tien,So du"
TCB_HEADER = "Ngay,So but toan,Noi dung giao dich,Ghi no,Ghi co"
MOMO_HEADER = "Thoi gian,Ma giao dich,Loai giao dich,Mo ta,So tien,Trang thai"


def csv_file(header: str, *rows: str) -> io.StringIO:
    """Tạo một 'file' CSV trong bộ nhớ từ tiêu đề và các dòng."""
    f = io.StringIO("\n".join((header, *rows)) + "\n")
    f.name = "test.csv"
    return f


@pytest.fixture(scope="session")
def sample_files() -> list[Path]:
    files = sorted(p for p in SAMPLES.glob("*.csv") if not p.name.startswith("_"))
    if len(files) != 3:
        pytest.skip("chưa có dữ liệu mẫu — chạy: python data/generator/gen_statements.py")
    return files
