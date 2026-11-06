"""Kiểm tra luồng giao diện bằng trình duyệt thật (Playwright), chạy trên dữ liệu mẫu.

Đổi ví, nút Back đóng hộp thoại, bộ lọc trên địa chỉ, gõ nhanh, tổng kết tháng, tạo / đổi hồ sơ,
mất mạng vẫn mở được bằng số liệu lần trước.

Cần build giao diện và chạy máy chủ trước:
    cd web && npm run build && cd ..
    pip install playwright && python -m playwright install chromium   (hoặc HEYMAI_BROWSER=chrome để dùng Chrome có sẵn)
    uvicorn vnfin_api.app:app --app-dir src --port 8000      (cửa sổ khác)
    python scripts/e2e_flows.py                               (HEYMAI_URL để đổi địa chỉ)

Bản demo tĩnh (npm run build:demo), chạy ở thư mục con như trên GitHub Pages:
    mkdir site && cp -r web/dist-demo site/heymai && python -m http.server 8001 --directory site
    HEYMAI_URL=http://127.0.0.1:8001/heymai/ HEYMAI_DEMO=1 python scripts/e2e_flows.py
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get("HEYMAI_URL", "http://127.0.0.1:8000/")
# Đánh dấu đã xem hướng dẫn lần đầu, để lớp phủ của Mai không che các nút trong những luồng khác.
NO_TOUR = "localStorage.setItem('heymai.tour', JSON.stringify({'tong-quan':true,'ke-hoach':true,'giao-dich':true,'day-em':true}));"
DEMO = os.environ.get("HEYMAI_DEMO") == "1"
CHANNEL = os.environ.get("HEYMAI_BROWSER")   # "chrome" / "msedge": dùng trình duyệt có sẵn, khỏi tải chromium của Playwright
results = []

def check(ok, msg):
    results.append(("ok " if ok else "FAIL ") + msg)

async def demo():
    """Bản demo: mở là thấy dữ liệu mẫu, không ảnh / file nào lỗi, ghi tay tính lại trong trình duyệt."""
    async with async_playwright() as p:
        b = await p.chromium.launch(channel=CHANNEL)
        pg = await (await b.new_context(viewport={"width": 390, "height": 844})).new_page()
        errs, missing = [], []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("response", lambda r: missing.append(r.url) if r.status >= 400 else None)
        await pg.goto(BASE, wait_until="networkidle")
        await pg.wait_for_selector(".pagetop", timeout=15000)
        banner = await pg.locator(".banner-sample").inner_text()
        check("Bản demo" in banner, f"mở là vào dữ liệu mẫu, có ghi bản demo: {banner[:50]!r}")
        await pg.wait_for_selector(".tour-card", timeout=5000)
        await pg.get_by_role("button", name="Bỏ qua").click(); await pg.wait_for_timeout(200)
        check(await pg.locator(".tour").count() == 0, "người mới vào: Mai hướng dẫn, bấm Bỏ qua là tắt")
        imgs = await pg.evaluate("[...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)")
        check(not imgs, f"mọi ảnh đều tải được: {imgs[:3]}")
        await pg.locator(".nav-fab button").click(); await pg.wait_for_timeout(300)
        await pg.keyboard.type("phở bò 45k"); await pg.wait_for_timeout(200)
        await pg.get_by_role("button", name="Lưu khoản chi").click(); await pg.wait_for_timeout(1500)
        toast = " ".join(await pg.locator(".toast").all_inner_texts())
        check("45.000" in toast, f"ghi tay không cần máy chủ: {toast[:60]!r}")
        scope = await pg.evaluate("navigator.serviceWorker.ready.then(r => r.scope)")
        check(scope == BASE, f"service worker đăng ký đúng thư mục: {scope}")
        check(not missing, f"không có đường dẫn nào lỗi: {missing[:3]}")
        check(not errs, f"không lỗi trang: {errs[:3]}")
        await b.close()


async def motion():
    """Chuyển động: Mai chớp mắt, hộp thoại trượt xuống rồi mới đóng, vuốt xuống để đóng, máy "giảm chuyển động" thì đóng ngay."""
    async with async_playwright() as p:
        b = await p.chromium.launch(channel=CHANNEL)
        for reduce in ("no-preference", "reduce"):
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, reduced_motion=reduce)
            pg = await ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(BASE, wait_until="networkidle")
            await pg.evaluate("localStorage.clear(); localStorage.setItem('vnfin.settings', JSON.stringify({mode:'sample', theme:'light'}));" + NO_TOUR)
            await pg.reload(wait_until="networkidle"); await pg.wait_for_selector(".pagetop")
            if reduce == "no-preference":
                # Mai trong thẻ chốt sổ (dữ liệu mẫu: 8 giờ tối) chớp mắt trong vài giây đầu; mặt Mai ở thẻ này chỉ hiện trên màn rộng
                await pg.set_viewport_size({"width": 1280, "height": 860}); await pg.reload(wait_until="networkidle"); await pg.wait_for_selector(".pagetop")
                seen = await pg.evaluate("""async () => { let m = 0; for (let i = 0; i < 70; i++) {
                    document.querySelectorAll('img.frame.blink').forEach(el => m = Math.max(m, +getComputedStyle(el).opacity));
                    await new Promise(r => setTimeout(r, 40)); } return m; }""")
                check(seen == 1, f"Mai chớp mắt: ảnh nhắm mắt có hiện ({seen})")
                await pg.set_viewport_size({"width": 390, "height": 844}); await pg.reload(wait_until="networkidle"); await pg.wait_for_selector(".pagetop")
            await pg.locator(".topbar .bell").click(); await pg.wait_for_timeout(400)
            await pg.get_by_role("button", name="Đóng").first.click()
            await pg.wait_for_timeout(60)
            still = await pg.locator("dialog.sheet[open]").count()
            await pg.wait_for_timeout(400)
            gone = await pg.locator("dialog.sheet[open]").count() == 0
            if reduce == "no-preference":
                check(still == 1 and gone, f"hộp thoại trượt xuống rồi mới đóng (60ms: còn {still}, 460ms: đã đóng {gone})")
                await pg.locator(".topbar .bell").click(); await pg.wait_for_timeout(400)
                box = await pg.locator("dialog.sheet[open] .sheet-head h2").bounding_box()
                await pg.mouse.move(box["x"] + 10, box["y"] + 10); await pg.mouse.down()
                for k in range(1, 9):
                    await pg.mouse.move(box["x"] + 10, box["y"] + 10 + k * 45); await pg.wait_for_timeout(16)
                await pg.mouse.up(); await pg.wait_for_timeout(500)
                check(await pg.locator("dialog.sheet[open]").count() == 0, "vuốt thanh tiêu đề xuống thì đóng hộp thoại")
                await pg.locator(".nav-item", has_text="Giao dịch").click(); await pg.wait_for_timeout(600)
                check("#/giao-dich" in pg.url and await pg.locator(".tx-page").count() == 1, "chuyển trang có chuyển cảnh vẫn tới đúng trang")
            else:
                check(still == 0, "giảm chuyển động: hộp thoại đóng ngay")
            check(not errs, f"không lỗi trang ({reduce}): {errs[:3]}")
            await ctx.close()
        await b.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel=CHANNEL)
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE, wait_until="networkidle")
        await pg.evaluate("localStorage.clear()")
        await pg.evaluate("localStorage.setItem('vnfin.settings', JSON.stringify({mode:'sample', theme:'light'}));" + NO_TOUR)
        await pg.reload(wait_until="networkidle")
        await pg.wait_for_selector(".pagetop")

        # 1. đổi ví: MoMo
        await pg.locator(".topbar .switcher").click()
        await pg.get_by_role("radio", name="MoMo").click()
        await pg.wait_for_timeout(300)
        sw = await pg.locator(".topbar .switcher").inner_text()
        check("MoMo" in sw, f"nút đổi ví hiện MoMo: {sw!r}")
        await pg.locator(".nav-item", has_text="Giao dịch").click()
        await pg.wait_for_timeout(500)
        subs = await pg.locator(".tx-days .row .sub").all_inner_texts()
        check(len(subs) > 0 and all("MoMo" in s for s in subs), f"giao dịch chỉ còn MoMo ({len(subs)} dòng)")
        # về tất cả ví
        await pg.locator(".topbar .switcher").click()
        await pg.get_by_role("radio", name="Tất cả ví").click()
        await pg.wait_for_timeout(300)

        # 2. Back đóng hộp thoại, không rời trang
        await pg.locator(".topbar .bell").click()
        await pg.wait_for_timeout(300)
        check(await pg.locator("dialog.sheet[open]").count() == 1, "chuông mở hộp thoại")
        await pg.go_back()
        await pg.wait_for_timeout(400)
        check(await pg.locator("dialog.sheet[open]").count() == 0, "Back đóng hộp thoại")
        check("#/giao-dich" in pg.url, f"vẫn ở trang Giao dịch: {pg.url}")
        # đóng bằng nút X rồi Back: rời trang như thường (không bị kẹt)
        await pg.locator(".topbar .bell").click(); await pg.wait_for_timeout(200)
        await pg.get_by_role("button", name="Đóng").first.click(); await pg.wait_for_timeout(300)
        await pg.go_back(); await pg.wait_for_timeout(500)
        check("#/giao-dich" not in pg.url, f"sau khi đóng bằng X, Back về trang trước: {pg.url}")

        # 3. bộ lọc nằm trên địa chỉ
        await pg.goto(BASE + "#/giao-dich?filter=unknown", wait_until="networkidle")
        await pg.wait_for_timeout(500)
        pressed = await pg.locator(".tabs .tab[aria-pressed=true]").inner_text()
        check("Chưa rõ" in pressed, f"mở #/giao-dich?filter=unknown thì lọc Chưa rõ: {pressed!r}")

        # 4. gõ nhanh
        await pg.locator(".nav-fab button").click()
        await pg.wait_for_timeout(300)
        focused = await pg.evaluate("document.activeElement && document.activeElement.id")
        check(focused == "qa-quick", f"ô gõ nhanh tự nhận con trỏ: {focused}")
        await pg.keyboard.type("phở bò 45k")
        await pg.wait_for_timeout(200)
        amt = await pg.locator(".money-field.big input").input_value()
        cat = await pg.locator(".cat-choice[aria-pressed=true]").inner_text()
        note = await pg.locator("#qa-note").input_value()
        check(amt == "45.000" and "Ăn uống" in cat and note == "phở bò", f"gõ nhanh điền sẵn: {amt} · {cat.strip()} · {note}")
        await pg.get_by_role("button", name="Lưu khoản chi").click()
        # máy chủ tính lại xong mới báo: chờ thông báo thay vì chờ cứng 1,5 giây
        await pg.locator(".toast").first.wait_for(timeout=10000)
        toast = " ".join(await pg.locator(".toast").all_inner_texts())
        check("45.000" in toast, f"lưu xong có thông báo: {toast[:60]!r}")

        # 5. tổng kết tháng
        await pg.locator(".nav-item", has_text="Báo cáo").click()
        await pg.wait_for_timeout(400)
        await pg.get_by_role("button", name="Xem tổng kết tháng").click()
        await pg.wait_for_timeout(400)
        check(await pg.locator(".recap").count() == 1, "mở tổng kết tháng")
        async with pg.expect_download() as dl:
            await pg.get_by_role("button", name="Lưu ảnh").click()
        d = await dl.value
        check(d.suggested_filename.startswith("heymai-thang-"), f"tải ảnh tổng kết: {d.suggested_filename}")
        await pg.keyboard.press("Escape")

        # 6. hồ sơ mới
        await pg.goto(BASE + "#/tong-quan", wait_until="networkidle"); await pg.wait_for_timeout(400)
        await pg.locator(".topbar .switcher").click()
        await pg.get_by_role("button", name="Thêm hồ sơ").click()
        await pg.get_by_label("Tên hồ sơ mới").fill("Mẹ")
        await pg.get_by_role("button", name="chị").click()
        async with pg.expect_navigation():
            await pg.get_by_role("button", name="Tạo và chuyển sang").click()
        await pg.wait_for_timeout(800)
        reg = json.loads(await pg.evaluate("localStorage.getItem('heymai.profiles')"))
        check(len(reg["list"]) == 2 and reg["active"] != "main", f"tạo hồ sơ mới và chuyển sang: {reg}")
        lead = await pg.locator(".lh-mai").inner_text()
        check("chị Mẹ" in lead, f"hồ sơ mới mở màn chào, gọi đúng tên: {lead[:40]!r}")
        main_settings = json.loads(await pg.evaluate("localStorage.getItem('vnfin.settings')"))
        check(main_settings.get("mode") == "sample", "hồ sơ chính còn nguyên")
        async with pg.expect_navigation():
            await pg.locator(".landing-profiles .profile-chip").first.click()
        await pg.wait_for_selector(".pagetop", timeout=15000)
        check(True, "quay về hồ sơ chính từ màn chào")

        # 7. mất mạng: vẫn mở được bằng số liệu lần trước (hồ sơ dùng thật, không phải dữ liệu mẫu)
        await pg.evaluate("localStorage.setItem('vnfin.settings', JSON.stringify({mode:'plan', onboarded:true, nickname:'Test', theme:'light'}))")
        await pg.goto(BASE + "#/tong-quan"); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(1500)
        await pg.route("**/api/**", lambda r: r.abort())
        await pg.reload(wait_until="domcontentloaded"); await pg.wait_for_timeout(2500)
        toasts = " ".join(await pg.locator(".toast").all_inner_texts())
        check(await pg.locator(".page").count() == 1 and "lần trước" in toasts, f"mất mạng vẫn mở được: {toasts[:70]!r}")

        check(not errs, f"không lỗi trang: {errs[:3]}")
        await b.close()

async def features():
    """Hướng dẫn lần đầu, ví tiết kiệm, ô chọn tự vẽ, xưng hô, khoản cố định điền sẵn."""
    async with async_playwright() as p:
        b = await p.chromium.launch(channel=CHANNEL)
        pg = await (await b.new_context(viewport={"width": 390, "height": 844})).new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(BASE, wait_until="networkidle")
        await pg.evaluate("localStorage.clear(); localStorage.setItem('vnfin.settings', JSON.stringify({mode:'sample', theme:'light', onboarded:true}))")
        await pg.reload(wait_until="networkidle"); await pg.wait_for_selector(".pagetop")

        # 1. hướng dẫn lần đầu: hiện, bấm Tiếp đổi bước, Esc tắt, mở lại không hiện nữa
        await pg.wait_for_selector(".tour-card", timeout=5000)
        first = await pg.locator(".tour-count").inner_text()
        await pg.get_by_role("button", name="Tiếp").click(); await pg.wait_for_timeout(300)
        second = await pg.locator(".tour-count").inner_text()
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(1200)
        check(first.startswith("1/") and second.startswith("2/") and await pg.locator(".tour").count() == 0,
              f"hướng dẫn: {first} → {second}, Esc tắt và không hiện lại")

        # 2. ví tiết kiệm: chậu mai mẫu đang lớn, bỏ thêm tiền thì phần trăm tăng
        before = await pg.locator(".pot-chip b").inner_text()
        await pg.locator(".pot-chip").click(); await pg.wait_for_timeout(400)
        await pg.get_by_role("button", name="Bỏ thêm").click()
        await pg.locator(".savings .money-field.big input").fill("2000000")
        await pg.get_by_role("button", name="Bỏ vào", exact=True).click(); await pg.wait_for_timeout(400)
        after = await pg.locator(".pot-chip b").first.inner_text()
        state = await pg.locator(".savings .pot").get_attribute("class")
        check(int(after.rstrip("%")) > int(before.rstrip("%")) and "pot-lon" in state, f"ví tiết kiệm: {before} → {after}, cây đang lớn")
        await pg.get_by_role("button", name="Rút ra").click()
        await pg.locator(".savings .money-field.big input").fill("500000")
        await pg.get_by_role("button", name="Rút ra", exact=True).last.click(); await pg.wait_for_timeout(400)
        state = await pg.locator(".savings .pot").get_attribute("class")
        check("pot-heo" in state, f"rút tiền để dành ra thì cây héo: {state}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)

        # 3. ô chọn giờ tự vẽ: bàn phím chọn được, lưu vào cài đặt
        await pg.goto(BASE + "#/cai-dat", wait_until="networkidle"); await pg.wait_for_timeout(500)
        await pg.locator("#rem-time").click(); await pg.wait_for_timeout(200)
        check(await pg.locator(".pick-pop:popover-open [role=option]").count() == 12, "ô giờ nhắc mở bảng 12 giờ")
        await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200)
        saved = json.loads(await pg.evaluate("localStorage.getItem('vnfin.settings')"))["reminderTime"]
        shown = await pg.locator("#rem-time").inner_text()
        check(saved == "21:30" and "21:30" in shown, f"phím mũi tên + Enter chọn giờ: {saved}")

        # 4. xưng hô: chọn "Ông" thì Mai xưng cháu
        await pg.get_by_role("button", name="Ông – cháu").click(); await pg.wait_for_timeout(200)
        head = await pg.locator("#me-h").inner_text()
        check(head == "Cháu gọi ông là gì?", f"xưng hô ông – cháu: {head!r}")

        # 5. lịch tự vẽ trong ghi tay: không chọn được ngày mai, chọn ngày khác thì nút hiện ngày đó
        await pg.locator(".nav-fab button").click(); await pg.wait_for_timeout(400)
        await pg.get_by_role("button", name="Ngày khác").click(); await pg.wait_for_timeout(200)
        future = await pg.locator(".cal-day:disabled").count()
        await pg.get_by_role("button", name="Ngày 5 tháng 9").click(); await pg.wait_for_timeout(200)
        btn = await pg.locator(".date-row .tab").last.inner_text()
        check(future > 0 and "05/09" in btn, f"lịch: {future} ngày tương lai bị khoá, chọn ngày 5 → {btn.strip()!r}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)

        # 6. lập kế hoạch từ đầu: khoản cố định điền sẵn
        await pg.evaluate("localStorage.setItem('vnfin.settings', JSON.stringify({mode:'plan', onboarded:true, theme:'light'}));" + NO_TOUR)
        await pg.goto(BASE + "#/ke-hoach"); await pg.reload(wait_until="networkidle"); await pg.wait_for_timeout(800)
        await pg.get_by_role("button", name="Tự lập từ đầu").click(); await pg.wait_for_timeout(300)
        await pg.locator(".money-field.big input").fill("8000000")
        await pg.get_by_role("button", name="Tiếp").click(); await pg.wait_for_timeout(300)
        names = await pg.locator(".fixed-item input[aria-label='Tên khoản']").evaluate_all("els => els.map(e => e.value)")
        check(names[:5] == ["Tiền nhà", "Tiền điện", "Tiền nước", "Mạng, 4G", "Gửi xe"], f"khoản cố định điền sẵn: {names}")

        check(not errs, f"không lỗi trang (tính năng mới): {errs[:3]}")
        await b.close()

asyncio.run(demo() if DEMO else main())
if not DEMO:
    asyncio.run(motion())
    asyncio.run(features())
print("\n".join(results))
sys.exit(1 if any(r.startswith("FAIL") for r in results) else 0)
