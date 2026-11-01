"""Xuất kết quả /api/analyze trên dữ liệu mẫu ra một file JSON cố định.

    python scripts/export_sample.py

Ghi ra ``web/tests/fixtures/sample-analysis.json``. File này là "bản mẫu vàng" nối hai nửa của app:
  * ``npm test`` tính lại số liệu tháng bằng TypeScript (web/src/summary.ts) từ chính các giao dịch trong
    file và so với số liệu Python đã tính: sửa một bên mà quên bên kia là test đỏ ngay.
  * ``pytest`` (tests/test_web_fixture.py) chạy lại pipeline Python và so với file: đổi cách tính ở Python
    mà quên chạy lại lệnh này cũng đỏ.
Chỉ dùng dữ liệu mô phỏng trong data/samples, không bao giờ dùng sao kê thật.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "tests" / "fixtures" / "sample-analysis.json"
FIXED_TIME = "2026-01-01T00:00:00+00:00"   # cố định để file không đổi mỗi lần chạy


def sample_analysis() -> dict:
    sys.path.insert(0, str(ROOT / "src"))
    from fastapi.testclient import TestClient

    from vnfin_api.app import app

    r = TestClient(app).post("/api/analyze", data={"sample": "true"})
    r.raise_for_status()
    data = r.json()
    data["meta"]["generated_at"] = FIXED_TIME
    return data


def dump(data: dict) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"   # giữ thứ tự khoá như API trả về


if __name__ == "__main__":
    OUT.write_text(dump(sample_analysis()), encoding="utf-8")
    print(f"Đã ghi {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")
