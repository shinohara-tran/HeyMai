"""Dựng bộ icon danh mục cho web từ thư mục SVG gốc của Alice (24×24, nét currentColor).

    python scripts/build_icons.py <thư mục icon gốc>      # vd. "F:\\project cá nhân\\mới\\finami_category_icons_v3"

Ghi ra web/src/categoryIcons.ts: mỗi mã danh mục một đoạn SVG bên trong thẻ <svg>, để nhúng thẳng
(icon ăn màu chữ, đổi theo theme sáng / tối). Chỉ cần chạy lại khi Alice sửa hoặc thêm icon.
"""
import re
import sys
from pathlib import Path

# tên file của Alice -> mã danh mục trong taxonomy.csv
SLUG_TO_CODES = {
    "nha-o": ["nha_o"], "hoa-don-vien-thong": ["hoa_don"], "nhu-yeu-pham": ["nhu_yeu_pham"], "an-uong": ["an_uong"],
    "di-chuyen": ["di_chuyen"], "suc-khoe": ["suc_khoe"], "mua-sam": ["mua_sam"], "giai-tri-xa-hoi": ["giai_tri"],
    "hoc-tap": ["hoc_tap"], "bao-hiem": ["bao_hiem"], "tra-no-tra-gop": ["tra_no"], "cho-di": ["cho_di"],
    "chuyen-cho-nguoi-khac": ["chuyen_nguoi_khac"], "rut-tien-mat": ["tien_mat"], "phi-ngan-hang": ["phi_ngan_hang"],
    "tiet-kiem": ["tiet_kiem"], "dau-tu": ["dau_tu"], "luong": ["luong"], "thu-nhap-phu": ["thu_nhap_phu"],
    "hoan-tien": ["hoan_tien"], "nhan-tu-nguoi-khac": ["nhan_tu_nguoi_khac"],
    "tu-chuyen-giua-tai-khoan": ["tu_chuyen"], "chua-ro": ["chua_ro_chi", "chua_ro_thu"],
}
OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "categoryIcons.ts"


def inner(svg: str) -> str:
    body = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S)
    if not body:
        raise ValueError("không thấy thẻ <svg>")
    text = re.sub(r"\s+", " ", body.group(1)).strip()
    if re.search(r"<script|on\w+=|href=", text, re.I):   # chỉ nhận hình vẽ thuần, vì đoạn này được nhúng thẳng vào trang
        raise ValueError("SVG có script / link")
    return text


def main(src: Path) -> None:
    files = {p.stem: p for p in src.rglob("*.svg")}
    missing = [s for s in SLUG_TO_CODES if s not in files]
    if missing:
        sys.exit(f"Thiếu icon: {', '.join(missing)}")
    lines = ["// Tự sinh bằng scripts/build_icons.py từ bộ icon của Alice. Đừng sửa tay, chạy lại script.",
             "export const CATEGORY_ICONS: Record<string, string> = {"]
    for slug, codes in SLUG_TO_CODES.items():
        markup = inner(files[slug].read_text(encoding="utf-8")).replace("\\", "\\\\").replace("`", "\\`")
        lines += [f"  {code}: `{markup}`," for code in codes]
    lines.append("};")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{len(SLUG_TO_CODES)} icon -> web/src/{OUT.name}")   # không in đường dẫn có dấu: console Windows cp1252 báo lỗi


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
