"""Bản mẫu vàng của giao diện web phải khớp với pipeline Python hiện tại.

Giao diện tính lại số liệu tháng bằng TypeScript khi xem từng ví (web/src/summary.ts). ``npm test`` so phần
TypeScript với file web/tests/fixtures/sample-analysis.json; test này giữ cho file đó luôn đúng với Python.
"""

import json
import sys
from pathlib import Path

import pytest

pytest.importorskip("fastapi")

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from export_sample import OUT, dump, sample_analysis  # noqa: E402


def test_ban_mau_vang_cua_web_con_moi():
    assert OUT.exists(), "Chưa có bản mẫu vàng: chạy python scripts/export_sample.py"
    fresh = json.loads(dump(sample_analysis()))
    saved = json.loads(OUT.read_text(encoding="utf-8"))
    assert saved == fresh, "Pipeline Python đã đổi: chạy python scripts/export_sample.py rồi chạy lại npm test"
