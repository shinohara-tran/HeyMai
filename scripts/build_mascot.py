"""Dựng bộ ảnh linh vật Mai cho web từ bản vẽ gốc (PNG nền trong, cỡ nào cũng được).

    pip install pillow            # numpy, scipy đã có trong requirements.txt
    python scripts/build_mascot.py <thư mục ảnh gốc>

Mỗi ảnh gốc được:
1. Đưa về cùng một khung: bề ngang tóc bằng nhau, mép trên tóc cùng một hàng, đầu nằm giữa.
   Nhờ vậy đổi tâm trạng thì đầu Mai không nhảy.
2. Làm đặc phần thân (bản gốc có chỗ chỉ đục 98–99%, trên nền tối nhìn hơi đục).
3. Thêm viền kem đều 6px (ở cỡ 512) quanh đường bao đã làm mượt: nền vàng hay nền tối đều rõ.
4. Xuất .webp 512×512 vào web/public/mascot/. Avatar 256×256 cắt từ mac-dinh, không viền.

Chớp mắt / nói: công cụ vẽ của Alice lần nào cũng vẽ lại cả ảnh, nên ảnh nhắm mắt (mac-dinh-chop.png) và hé miệng
(mac-dinh-mo.png) không trùng khung với mac-dinh. Script canh khớp chúng vào mac-dinh (dò tỉ lệ + dịch theo vùng da mặt),
rồi chỉ lấy đúng cụm mắt / vùng miệng dán lên mac-dinh, mép hoà mềm. Ra mac-dinh-chop.webp, mac-dinh-mo.webp trùng khít
mac-dinh, app chồng lên để chớp mắt / nhép miệng.

Chậu mai của ví tiết kiệm (chau-heo.png, chau-lon.png, chau-no.png, không bắt buộc): mỗi bản vẽ một cỡ chậu, nên đưa về
cùng bề ngang đĩa lót chậu, cùng đáy, rồi viền kem như Mai. Cây héo thấp hơn, cây trổ bông to hơn: đúng ý đồ.

Bản gốc (mỗi ảnh ~1,5MB) không để trong repo.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "mascot"

FACES = ["mac-dinh", "mac-dinh-nham", "lo-lang", "suy-nghi", "mat-sao", "buon-ngu", "phong-ma",
         "xin-loi", "ngac-nhien", "om-heo", "like", "che-mat", "ngai-ngung", "mat-tim"]
FRAME, HEAD_W, TOP = 1024, 700, 110      # khung làm việc, bề ngang tóc, mép trên tóc
SIZE, AVATAR = 512, 256
CREAM = np.array([255, 247, 231]) / 255
OUTLINE = 6 * FRAME / SIZE               # 6px ở cỡ xuất


def head_box(alpha: np.ndarray) -> tuple[int, int, int]:
    """Mép trên và bề ngang tóc, đo ở 45% trên cùng để tay / đạo cụ phía dưới không làm lệch."""
    m = alpha > 128
    ys, _ = np.nonzero(m)
    top, bottom = ys.min(), ys.max()
    cols = np.nonzero(m[top: top + int((bottom - top) * 0.45)].any(0))[0]
    return top, cols.min(), cols.max()


def normalize(im: Image.Image) -> Image.Image:
    a = np.array(im)[..., 3].copy()
    a[a >= 240] = 255
    im.putalpha(Image.fromarray(a))
    top, x0, x1 = head_box(a)
    s = HEAD_W / (x1 - x0)
    big = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (FRAME, FRAME))
    canvas.paste(big, (round(FRAME / 2 - (x0 + x1) / 2 * s), round(TOP - top * s)), big)
    return canvas


def outline(im: Image.Image, fill: bool = True) -> Image.Image:
    """``fill=False``: không lấp lỗ (khe giữa cành lá của chậu mai), chỉ viền đường bao."""
    a = np.array(im)[..., 3] > 100
    r = 6
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    shape = ndi.binary_closing(np.pad(a, r), structure=xx * xx + yy * yy <= r * r)[r:-r, r:-r]
    shape = ndi.gaussian_filter((ndi.binary_fill_holes(shape) if fill else shape).astype(float), 3) > 0.5
    d = ndi.distance_transform_edt(~shape)
    ring = np.clip(OUTLINE - d + 0.5, 0, 1)
    layer = np.zeros((*a.shape, 4))
    layer[..., :3] = CREAM
    layer[..., 3] = np.maximum(ring, shape)
    out = Image.fromarray((layer * 255).round().astype("uint8"), "RGBA")
    out.alpha_composite(im)
    return out


# shortcut: toạ độ mắt / miệng đo trên mac-dinh hiện tại (khung gốc 1254); Alice vẽ lại mac-dinh thì đo lại.
EYES = [(500, 860), (812, 826)]
MOUTH = (660, 985)


def align(base: Image.Image, other: Image.Image, k: int = 4) -> tuple[float, float, float]:
    """Tỉ lệ + dịch đưa ``other`` khớp ``base`` theo vùng da mặt (bỏ mắt, miệng). Dò trên ảnh thu nhỏ ``k`` lần."""
    n = base.width // k
    c = n / 2
    b = np.array(base.resize((n, n), Image.LANCZOS)).astype(float)
    o = other.resize((n, n), Image.LANCZOS)
    yy, xx = np.mgrid[0:n, 0:n] * k
    holes = np.zeros_like(xx, dtype=bool)
    for cx, cy in [*EYES, MOUTH]:
        holes |= ((xx - cx) / 120) ** 2 + ((yy - cy) / 100) ** 2 < 1
    region = (xx > 380) & (xx < 920) & (yy > 560) & (yy < 1080) & ~holes

    def score(s, dx, dy):
        w = np.array(o.transform((n, n), Image.AFFINE, (1 / s, 0, c - (c + dx / k) / s, 0, 1 / s, c - (c + dy / k) / s),
                                 resample=Image.BILINEAR)).astype(float)
        m = region & (w[..., 3] > 200) & (b[..., 3] > 200)
        return np.abs(w[..., :3] - b[..., :3])[m].mean()

    best = min((score(s, dx, dy), s, dx, dy) for s in np.arange(0.88, 1.081, 0.01)
               for dx in range(-48, 49, 4) for dy in range(-64, 33, 4))
    _, s0, x0, y0 = best
    best = min((score(s, dx, dy), s, dx, dy) for s in np.arange(s0 - 0.01, s0 + 0.011, 0.0025)
               for dx in range(x0 - 4, x0 + 5) for dy in range(y0 - 4, y0 + 5))
    return best[1:]


def warp(im: Image.Image, s: float, dx: float, dy: float) -> Image.Image:
    c = im.width / 2
    return im.transform(im.size, Image.AFFINE, (1 / s, 0, c - (c + dx) / s, 0, 1 / s, c - (c + dy) / s), resample=Image.BICUBIC)


def eye_mask(base: Image.Image) -> np.ndarray:
    """Đúng hai cụm mắt của mac-dinh (tròng tím, lòng trắng, mi), nới ra một chút, mép mềm."""
    rgb = np.array(base.convert("RGB")).astype(float)
    hsv = np.array(base.convert("RGB").convert("HSV")).astype(float) / 255
    h, sat, v = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]
    yy, xx = np.mgrid[0:base.height, 0:base.width]
    win = np.zeros(h.shape, dtype=bool)
    for cx, cy in EYES:
        win |= ((xx - cx) / 130) ** 2 + ((yy - cy) / 110) ** 2 < 1
    iris = (sat > 0.3) & (h > 250) & (h < 330) & (v > 0.25)
    lash = ((h > 330) | (h < 25)) & (sat > 0.45) & (v < 0.8)
    white = (sat < 0.12) & (v > 0.82) & (rgb[..., 2] >= rgb[..., 0] - 6)
    r = 9
    yk, xk = np.ogrid[-r:r + 1, -r:r + 1]
    disk = xk * xk + yk * yk <= r * r
    eye = ndi.binary_opening(ndi.binary_fill_holes(ndi.binary_closing((iris | lash | white) & win, disk, iterations=2)), disk)
    lab, n = ndi.label(eye)
    eye = np.isin(lab, 1 + np.argsort(ndi.sum(eye, lab, range(1, n + 1)))[-2:])
    return ndi.gaussian_filter(ndi.binary_dilation(eye, disk, iterations=2).astype(float), 5)


def mouth_mask(size: int) -> np.ndarray:
    yy, xx = np.mgrid[0:size, 0:size].astype(float)
    d = np.sqrt(((xx - MOUTH[0]) / 85) ** 2 + ((yy - MOUTH[1]) / 62) ** 2)
    return np.clip((1 - d) * 62 / 22 + 0.5, 0, 1)


def paste(base: Image.Image, other: Image.Image, mask: np.ndarray) -> Image.Image:
    b, o = np.array(base).astype(float), np.array(other).astype(float)
    b[..., :3] = o[..., :3] * mask[..., None] + b[..., :3] * (1 - mask[..., None])
    return Image.fromarray(b.round().astype("uint8"), "RGBA")


POTS = ["chau-heo", "chau-lon", "chau-no"]
POT_W, POT_BOTTOM, POT_SIZE = 360, 1000, 384     # bề ngang đĩa lót, đáy chậu (khung 1024), cỡ xuất


def pot(im: Image.Image) -> Image.Image:
    """Đo đĩa lót ở 12% dưới cùng của hình, phóng cho bằng POT_W, đặt đáy chậu ở POT_BOTTOM, giữa khung."""
    a = np.array(im)[..., 3].copy()
    a[a >= 240] = 255
    im.putalpha(Image.fromarray(a))
    ys, _ = np.nonzero(a > 128)
    top, bottom = ys.min(), ys.max()
    cols = np.nonzero((a[bottom - int((bottom - top) * 0.12): bottom + 1] > 128).any(0))[0]
    s = POT_W / (cols.max() - cols.min())
    big = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (FRAME, FRAME))
    canvas.paste(big, (round(FRAME / 2 - (cols.min() + cols.max()) / 2 * s), round(POT_BOTTOM - bottom * s)), big)
    return canvas


def build_pots(src: Path) -> None:
    for name in POTS:
        if not (src / f"{name}.png").is_file():
            continue
        im = pot(Image.open(src / f"{name}.png").convert("RGBA"))
        ys, xs = np.nonzero(np.array(im)[..., 3] > 10)
        margin = min(xs.min(), ys.min(), FRAME - 1 - xs.max(), FRAME - 1 - ys.max())
        assert margin > OUTLINE + 4, f"{name}: sát mép khung ({margin}px), viền sẽ bị cắt"
        outline(im, fill=False).resize((POT_SIZE, POT_SIZE), Image.LANCZOS).save(OUT / f"{name}.webp", quality=88, method=6)
        print(f"  {name}.webp")


def main(src: Path) -> None:
    missing = [n for n in FACES if not (src / f"{n}.png").is_file()]
    if missing:
        sys.exit(f"Thiếu ảnh gốc: {', '.join(missing)}")
    OUT.mkdir(parents=True, exist_ok=True)
    for name in FACES:
        face = normalize(Image.open(src / f"{name}.png").convert("RGBA"))
        ys, xs = np.nonzero(np.array(face)[..., 3] > 10)
        margin = min(xs.min(), ys.min(), FRAME - 1 - xs.max(), FRAME - 1 - ys.max())
        assert margin > OUTLINE + 4, f"{name}: sát mép khung ({margin}px), viền sẽ bị cắt"
        outline(face).resize((SIZE, SIZE), Image.LANCZOS).save(OUT / f"{name}.webp", quality=88, method=6)
        if name == "mac-dinh":
            # avatar: khuôn mặt giữa khung, cắt vuông quanh mắt và má
            box = (FRAME / 2 - 300, TOP + 150, FRAME / 2 + 300, TOP + 750)
            face.crop(tuple(round(v) for v in box)).resize((AVATAR, AVATAR), Image.LANCZOS).save(OUT / "avatar.webp", quality=88, method=6)
        print(f"  {name}.webp")
    base = Image.open(src / "mac-dinh.png").convert("RGBA")
    for name, mask in [("mac-dinh-chop", eye_mask), ("mac-dinh-mo", lambda b: mouth_mask(b.width))]:
        if not (src / f"{name}.png").is_file():
            print(f"  (không có {name}.png: bỏ qua, Mai sẽ không {'chớp mắt' if name.endswith('chop') else 'nhép miệng'})")
            continue
        other = Image.open(src / f"{name}.png").convert("RGBA")
        s, dx, dy = align(base, other)
        print(f"  {name}.webp  (canh khớp: tỉ lệ {s:.3f}, dịch {dx:+d},{dy:+d}px)")
        frame = paste(base, warp(other, s, dx, dy), mask(base))
        outline(normalize(frame)).resize((SIZE, SIZE), Image.LANCZOS).save(OUT / f"{name}.webp", quality=88, method=6)
    build_pots(src)
    print(f"Xong: {len(FACES)} ảnh + avatar trong {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
