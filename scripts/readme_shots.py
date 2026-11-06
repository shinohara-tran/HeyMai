"""Chụp lại ảnh README (dữ liệu mẫu) bằng trình duyệt thật: 5 màn điện thoại ghép một hàng + trang Hôm nay trên máy tính.

Cần máy chủ đang chạy (xem scripts/e2e_flows.py) và Pillow:
    HEYMAI_BROWSER=chrome python scripts/readme_shots.py      (HEYMAI_URL để đổi địa chỉ)
Ghi đè docs/anh/dien-thoai.webp và docs/anh/may-tinh.webp.
"""
import io, os
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

BASE = os.environ.get("HEYMAI_URL", "http://127.0.0.1:8000/")
CHANNEL = os.environ.get("HEYMAI_BROWSER")
OUT = Path(__file__).resolve().parent.parent / "docs" / "anh"
SEEN = "localStorage.setItem('heymai.tour', JSON.stringify({'tong-quan':true,'ke-hoach':true,'giao-dich':true,'day-em':true}));"


def fresh(pg, theme="light"):
    pg.goto(BASE, wait_until="networkidle")
    pg.evaluate(f"localStorage.clear(); localStorage.setItem('vnfin.settings', JSON.stringify({{mode:'sample', theme:'{theme}'}}));" + SEEN)
    pg.reload(wait_until="networkidle"); pg.wait_for_selector(".pagetop"); pg.wait_for_timeout(1200)


def shot(pg) -> Image.Image:
    pg.evaluate("document.getAnimations().forEach(a => { try { a.finish() } catch {} })")
    return Image.open(io.BytesIO(pg.screenshot()))


with sync_playwright() as p:
    b = p.chromium.launch(channel=CHANNEL)
    ctx = b.new_context(viewport={"width": 390, "height": 812}, device_scale_factor=2, reduced_motion="reduce")
    pg = ctx.new_page()
    phones = []
    fresh(pg); phones.append(shot(pg))                                   # Hôm nay, sáng
    fresh(pg, "dark"); phones.append(shot(pg))                           # Hôm nay, tối
    fresh(pg); pg.locator(".topbar .switcher").click(); pg.wait_for_timeout(800); phones.append(shot(pg))   # Hồ sơ và ví
    fresh(pg); pg.goto(BASE + "#/giao-dich"); pg.wait_for_timeout(1500); phones.append(shot(pg))           # Giao dịch
    fresh(pg)                                                            # lỡ tiêu quá: ghi một khoản lớn
    pg.locator(".nav-fab button").click(); pg.wait_for_timeout(400)
    pg.keyboard.type("lẩu sinh nhật 900k"); pg.wait_for_timeout(300)
    pg.get_by_role("button", name="Lưu khoản chi").click(); pg.locator(".toast").first.wait_for(timeout=10000); pg.wait_for_timeout(800)
    phones.append(shot(pg))
    w, h = phones[0].size
    gap = 24
    row = Image.new("RGB", (len(phones) * w + (len(phones) - 1) * gap, h), "#FFF7E7")
    for i, im in enumerate(phones):
        row.paste(im, (i * (w + gap), 0))
    row.thumbnail((1400, 10_000), Image.LANCZOS)
    row.save(OUT / "dien-thoai.webp", "WEBP", quality=82, method=6)

    desk = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1, reduced_motion="reduce").new_page()
    fresh(desk); shot(desk).convert("RGB").save(OUT / "may-tinh.webp", "WEBP", quality=82, method=6)
    b.close()
print("đã ghi", OUT / "dien-thoai.webp", OUT / "may-tinh.webp")
