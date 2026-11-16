"""API web cho vnfin.

Nguyên tắc: **không lưu gì cả**. File sao kê được đọc trong bộ nhớ, xử lý xong
trả kết quả rồi bỏ. Cài đặt và luật riêng của người dùng nằm ở trình duyệt của
họ và được gửi kèm mỗi lần phân tích.

    POST /api/analyze    file sao kê (hoặc sample=true, hoặc chỉ khoản ghi tay) + luật riêng + danh mục riêng
                         + quyết định về cặp tự chuyển → giao dịch, cặp tự chuyển, số liệu tháng,
                         khoản định kỳ (kèm đổi giá)
    POST /api/inspect    nhận diện từng file: của ngân hàng nào, bao nhiêu giao dịch, từ ngày nào tới ngày nào
    GET  /api/taxonomy   danh mục
    GET  /api/health

Nếu đã build giao diện (``web/dist``), app phục vụ luôn giao diện ở ``/``.
"""

from __future__ import annotations

import io
import os
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from vnfin import VnfinError
from vnfin.taxonomy import load_taxonomy

from .core import _parse_owners, _taxonomy_json, analyze_files, inspect_files

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = Path(os.environ.get("VNFIN_SAMPLES", ROOT / "data" / "samples"))
WEB_DIST = Path(os.environ.get("VNFIN_WEB_DIST", ROOT / "web" / "dist"))
# Ảnh linh vật đọc thẳng từ thư mục nguồn: thay ảnh không cần build lại giao diện.
MASCOT_DIR = Path(os.environ.get("VNFIN_MASCOT_DIR", ROOT / "web" / "public" / "mascot"))
SAMPLE_OWNER = "NGUYEN MINH AN"      # chủ tài khoản trong dữ liệu mô phỏng (người giả định)

MAX_FILES = 12
MAX_BYTES = 5 * 1024 * 1024          # mỗi file

app = FastAPI(title="vnfin", version="0.2.0", docs_url="/api/docs", openapi_url="/api/openapi.json")


async def _read_uploads(files: list[UploadFile]) -> list[io.BytesIO]:
    if len(files) > MAX_FILES:
        raise HTTPException(422, f"Tối đa {MAX_FILES} file một lần")
    buffers = []
    for f in files:
        data = await f.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, f"File {f.filename} lớn hơn {MAX_BYTES // (1024 * 1024)} MB")
        buf = io.BytesIO(data)
        buf.name = f.filename or "sao-ke.csv"
        buffers.append(buf)
    return buffers


def _sample_files() -> list[Path]:
    files = sorted(p for p in SAMPLES.glob("*.csv") if not p.name.startswith("_") and p.name != "user_rules.csv")
    if not files:
        raise HTTPException(503, "Máy chủ chưa có dữ liệu mẫu")
    return files


# ------------------------------------------------------------------ endpoint

@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/taxonomy")
def taxonomy() -> list[dict]:
    return _taxonomy_json(load_taxonomy())


@app.post("/api/inspect")
async def inspect(files: list[UploadFile] = File(default=[])) -> list[dict]:
    """Đọc thử từng file để người dùng thấy em nhận ra file nào, trước khi phân tích."""
    return inspect_files(await _read_uploads(files))


@app.post("/api/analyze")
async def analyze(
    files: list[UploadFile] = File(default=[]),
    sample: bool = Form(False),
    owner_names: str = Form(""),
    user_rules: str = Form("{}"),
    manual_entries: str = Form("[]"),
    custom_categories: str = Form("[]"),
    transfer_decisions: str = Form("{}"),
    plan_only: bool = Form(False),
) -> dict:
    owners = _parse_owners(owner_names)
    if sample:
        inputs, owners = _sample_files(), owners or (SAMPLE_OWNER,)
    elif files:
        inputs = await _read_uploads(files)
    elif plan_only or manual_entries.strip() not in ("", "[]"):
        inputs = []          # chỉ có kế hoạch và khoản ghi tay, chưa có sao kê
    else:
        raise HTTPException(422, "Chưa có file sao kê nào")

    try:
        return analyze_files(inputs, mode="sample" if sample else ("upload" if inputs else "plan"), owners=owners,
                             user_rules=user_rules, manual_entries=manual_entries,
                             custom_categories=custom_categories, transfer_decisions=transfer_decisions)
    except VnfinError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:   # lỗi không lường trước: chi tiết chỉ in ở terminal, không gửi ra trình duyệt
        import traceback
        traceback.print_exc()
        raise HTTPException(500, "Em gặp lỗi không lường trước khi đọc file. "
                                 "Chi tiết lỗi đã ghi ở cửa sổ chạy máy chủ (terminal).") from exc


# ------------------------------------------------------------------ giao diện đã build

@app.get("/mascot/{name}", include_in_schema=False)
def mascot(name: str):
    """Ảnh linh vật: ưu tiên web/public/mascot/ (nơi người dùng thả ảnh mới), rồi mới tới bản build.

    Hỏi <tên>.png mà chỉ có <tên>.webp thì trả luôn bản .webp, để trình duyệt khỏi báo lỗi 404
    cho từng tư thế chưa có ảnh mới. Không có cả hai thì trả 404 thật (không trả trang chủ).
    Không cho trình duyệt nhớ lâu, để thay ảnh xong tải lại trang là thấy.
    """
    names = [name] + ([name[:-4] + ".webp"] if name.lower().endswith(".png") else [])
    for candidate in names:
        for folder in (MASCOT_DIR, WEB_DIST / "mascot"):
            target = (folder / candidate).resolve()
            if folder.is_dir() and target.is_file() and folder.resolve() in target.parents:
                return FileResponse(target, headers={"Cache-Control": "no-cache"})
    raise HTTPException(404, "Không có ảnh này")


if WEB_DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Không có đường dẫn này")
        target = (WEB_DIST / path).resolve()
        if path and target.is_file() and WEB_DIST.resolve() in target.parents:
            return FileResponse(target)
        return FileResponse(WEB_DIST / "index.html")
