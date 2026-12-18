#!/usr/bin/env python3
"""
Build 2K (1440x2560) additive lighting assets for the 9:16 Mobile Conservatory Viewer.

Pipeline:
1. Upscale the daytime morning scene (`morning_original.jpg`) to exact 9:16 2K
   (1440x2560) WebP (`morning.webp`).
2. Upscale the night reference (`base_off_original.jpg`) to 1440x2560, attenuate
   ambient night visibility by ~50% in linear light to create `base_off.webp`,
   and extract an exact 0px-aligned additive `delta_moonlight.webp` pass so the
   ambient night light can be smoothly dimmed from 0% to 100%.
3. For any available single-light passes (`lit_sconces.jpg`, `lit_floor.jpg`,
   `lit_pendant.jpg`, `lit_table.jpg`, `lit_candle.jpg`), compute denoised sRGB
   additive delta maps (`delta_<id>.webp`) and reconstructed `lit_<id>.webp`.
4. When all 5 single-light passes are present, export all 32 (2^5) composited
   lighting combinations to `assets/mobile/combinations/`.
5. Optionally write side-by-side visual review sheets to `--review-out`.
"""

from __future__ import annotations

import argparse
import json
from itertools import product
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageStat


FIXTURES: List[Tuple[str, str, str]] = [
    ("sconces", "Pleated Wall Sconces", "Sconces"),
    ("floor", "Sage Dome Floor Lamp", "Floor"),
    ("pendant", "Opal-Glass Pendant", "Pendant"),
    ("table", "Terracotta Table Lamp", "Table"),
    ("candle", "Brass Candle Lantern", "Candle"),
]

TARGET_SIZE = (1440, 2560)  # Exact 9:16 2K (QHD) vertical render resolution
LQIP_SIZE = (288, 512)


def _build_linear_scale_lut(linear_gain: float) -> List[int]:
    """Build an 8-bit sRGB LUT that scales light intensity by `linear_gain` in linear space."""
    lut: List[int] = []
    for i in range(256):
        s = i / 255.0
        lin = s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4
        dim_lin = max(0.0, min(1.0, lin * linear_gain))
        out_s = dim_lin * 12.92 if dim_lin <= 0.0031308 else 1.055 * (dim_lin ** (1.0 / 2.4)) - 0.055
        lut.append(int(round(max(0.0, min(1.0, out_s)) * 255.0)))
    return lut


def dim_ambient_night_base(orig_img: Image.Image, ambient_visibility: float = 0.50) -> Image.Image:
    """Reduce ambient night visibility by ~(1 - ambient_visibility) in linear light.

    Uses a smooth horizontal/skylight spatial gradient so the right-side glass
    ambient spill is pulled down cleanly while keeping silhouettes subtly legible.
    Subtracting the resulting base from `orig_img` yields an exact 0px-aligned
    additive `delta_moonlight` pass.
    """
    w, h = orig_img.size

    # Linear gain ~0.24 corresponds to roughly 50% perceptual sRGB luminance reduction
    # (0.5^2.2 ≈ 0.22). Slightly deeper attenuation on the right-side window spill.
    left_gain = ambient_visibility ** 2.15       # ~0.225 at 0.50
    right_gain = (ambient_visibility * 0.88) ** 2.15  # ~0.171 at 0.50

    lut_left = _build_linear_scale_lut(left_gain) * 3
    lut_right = _build_linear_scale_lut(right_gain) * 3

    img_left = orig_img.point(lut_left)
    img_right = orig_img.point(lut_right)

    # Smooth left-to-right gradient mask (0 on left walnut wall -> 255 on right glass)
    grad_row = [int(round(255.0 * (x / max(1, w - 1)) ** 1.25)) for x in range(w)]
    mask_1d = Image.new("L", (w, 1))
    mask_1d.putdata(grad_row)
    mask = mask_1d.resize((w, h), Image.Resampling.BILINEAR)

    return Image.composite(img_right, img_left, mask)


def compute_clean_delta(
    base_img: Image.Image,
    lit_img: Image.Image,
    low_thresh: float = 3.0,
    high_thresh: float = 9.0,
    blur_radius: float = 3.0,
) -> Image.Image:
    """Compute a denoised sRGB additive delta map on a pure black background."""
    raw_delta = ImageChops.subtract(lit_img, base_img)

    # Max-channel energy map
    r, g, b = raw_delta.split()
    max_ch = ImageChops.lighter(ImageChops.lighter(r, g), b)
    smooth_energy = max_ch.filter(ImageFilter.GaussianBlur(radius=blur_radius))
    direct_scaled = max_ch.point(lambda v: int(round(v * 0.6)))
    energy = ImageChops.lighter(smooth_energy, direct_scaled)

    # Smoothstep gate [low_thresh, high_thresh] -> [0, 255]
    def _gate_val(v: int) -> int:
        t = max(0.0, min(1.0, (v - low_thresh) / max(1e-6, high_thresh - low_thresh)))
        s = t * t * (3.0 - 2.0 * t)
        return int(round(s * 255.0))

    gate = energy.point(_gate_val)
    black = Image.new("RGB", raw_delta.size, (0, 0, 0))
    return Image.composite(raw_delta, black, gate)


def compute_clean_bright_delta(
    base_img: Image.Image,
    lit_img: Image.Image,
    low_thresh: float = 3.5,
    high_thresh: float = 11.0,
    blur_radius: float = 4.5,
    tail_blur: float = 1.6,
) -> Image.Image:
    """Compute a denoised sRGB additive delta map for 100%-brightness passes.

    Applies gentle Gaussian smoothing exclusively in faint falloff tails
    (energy < 25) to suppress AI/JPEG speckle while keeping bright highlights,
    textures, and glass reflections razor-sharp.
    """
    raw_delta = ImageChops.subtract(lit_img, base_img)

    r, g, b = raw_delta.split()
    max_ch = ImageChops.lighter(ImageChops.lighter(r, g), b)
    smooth_energy = max_ch.filter(ImageFilter.GaussianBlur(radius=blur_radius))
    direct_scaled = max_ch.point(lambda v: int(round(v * 0.55)))
    energy = ImageChops.lighter(smooth_energy, direct_scaled)

    def _gate_val(v: int) -> int:
        t = max(0.0, min(1.0, (v - low_thresh) / max(1e-6, high_thresh - low_thresh)))
        s = t * t * (3.0 - 2.0 * t)
        return int(round(s * 255.0))

    gate = energy.point(_gate_val)

    soft_delta = raw_delta.filter(ImageFilter.GaussianBlur(radius=tail_blur))

    def _detail_weight(v: int) -> int:
        t = max(0.0, min(1.0, (v - 7.0) / 18.0))
        s = t * t * (3.0 - 2.0 * t)
        return int(round(s * 255.0))

    detail_mask = energy.point(_detail_weight)
    denoised_delta = Image.composite(raw_delta, soft_delta, detail_mask)

    black = Image.new("RGB", raw_delta.size, (0, 0, 0))
    return Image.composite(denoised_delta, black, gate)


def align_pendant_skylight_reflection(
    delta_bright: Image.Image,
    delta_normal: Image.Image,
    boost_gain: float = 1.38,
) -> Image.Image:
    """Lock the pendant's skylight glass reflection to the exact pixel position
    of the normal pass so crossfading 50% -> 100% never produces a shifted or
    double reflection in the upper-right skylight panes."""
    w, h = delta_bright.size
    black = Image.new("RGB", (w, h), (0, 0, 0))

    # Mask out any shifted reflection in the lower skylight pane
    erase_mask = Image.new("L", (w, h), 0)
    draw_erase = ImageDraw.Draw(erase_mask)
    draw_erase.ellipse(
        [int(w * 0.74), int(h * 0.095), int(w * 0.92), int(h * 0.195)],
        fill=255,
    )
    erase_mask = erase_mask.filter(ImageFilter.GaussianBlur(radius=max(4.0, w * 0.0095)))
    cleaned = Image.composite(black, delta_bright, erase_mask)

    # Composite a smoothly brightened copy of the normal pass's exact top-pane reflection
    refl_mask = Image.new("L", (w, h), 0)
    draw_refl = ImageDraw.Draw(refl_mask)
    draw_refl.ellipse(
        [int(w * 0.71), int(h * 0.005), int(w * 0.87), int(h * 0.095)],
        fill=255,
    )
    refl_mask = refl_mask.filter(ImageFilter.GaussianBlur(radius=max(3.5, w * 0.008)))
    normal_boosted = delta_normal.point(lambda v: min(255, int(round(v * boost_gain))))
    return Image.composite(normal_boosted, cleaned, refl_mask)


def neutralize_floor_color(delta_bright: Image.Image) -> Image.Image:
    """Shift the bright floor lamp delta in linear light from warm amber toward
    a crisp, soft-neutral reading white (~3800K) while preserving luminance."""
    r_lut = _build_linear_scale_lut(0.78)
    g_lut = _build_linear_scale_lut(1.16)
    b_lut = _build_linear_scale_lut(1.88)
    r_ch, g_ch, b_ch = delta_bright.split()
    return Image.merge("RGB", (r_ch.point(r_lut), g_ch.point(g_lut), b_ch.point(b_lut)))


def upscale_2k(img: Image.Image) -> Image.Image:
    """Upscale to exact 9:16 2K (1440x2560) with subtle photographic micro-contrast."""
    if img.size != TARGET_SIZE:
        img = img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
    return img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=45, threshold=3))


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def make_grid(
    tiles: List[Tuple[str, Image.Image]],
    cols: int,
    tile_w: int,
    tile_h: int,
    padding: int = 18,
    label_h: int = 38,
) -> Image.Image:
    rows = (len(tiles) + cols - 1) // cols
    canvas_w = padding + cols * (tile_w + padding)
    canvas_h = padding + rows * (tile_h + label_h + padding)
    canvas = Image.new("RGB", (canvas_w, canvas_h), (12, 12, 12))
    draw = ImageDraw.Draw(canvas)
    font = load_font(18)

    for idx, (label, img) in enumerate(tiles):
        r, c = divmod(idx, cols)
        x = padding + c * (tile_w + padding)
        y = padding + r * (tile_h + label_h + padding)
        resized = img.resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        canvas.paste(resized, (x, y))
        draw.rectangle([x, y, x + tile_w - 1, y + tile_h - 1], outline=(48, 48, 48), width=1)
        draw.text((x + 4, y + tile_h + 8), label, fill=(232, 232, 232), font=font)

    return canvas


def mean_luma(img: Image.Image) -> float:
    st = ImageStat.Stat(img)
    return sum(st.mean[:3]) / 3.0


def main() -> None:
    parser = argparse.ArgumentParser(description="Build 2K mobile conservatory lighting assets.")
    parser.add_argument("--source-dir", type=Path, default=Path("assets/mobile/source"))
    parser.add_argument("--web-out", type=Path, default=Path("public/assets/mobile/lights"))
    parser.add_argument("--combos-out", type=Path, default=Path("assets/mobile/combinations"))
    parser.add_argument("--review-out", type=Path, default=None)
    parser.add_argument("--ambient-visibility", type=float, default=0.50)
    args = parser.parse_args()

    args.web_out.mkdir(parents=True, exist_ok=True)
    if args.review_out:
        args.review_out.mkdir(parents=True, exist_ok=True)

    # 1. Daytime 2K upscale (morning.webp)
    morning_src = args.source_dir / "morning_original.jpg"
    morning_img: Image.Image | None = None
    if morning_src.exists():
        morning_img = upscale_2k(Image.open(morning_src).convert("RGB"))
        morning_webp = args.web_out / "morning.webp"
        morning_img.save(morning_webp, format="WEBP", quality=92, method=6)
        print(
            f"Saved {morning_webp} ({morning_webp.stat().st_size / 1024:.1f} KB) | "
            f"size={morning_img.size} | mean luma={mean_luma(morning_img):.1f}"
        )

    # 2. Nighttime base_off (50% reduced ambient visibility) + controllable delta_moonlight
    orig_night_raw = Image.open(args.source_dir / "base_off_original.jpg").convert("RGB")
    orig_night_2k = upscale_2k(orig_night_raw)

    base_off_img = dim_ambient_night_base(orig_night_2k, ambient_visibility=args.ambient_visibility)
    base_webp = args.web_out / "base_off.webp"
    base_off_img.save(base_webp, format="WEBP", quality=92, method=6)
    print(
        f"Saved {base_webp} ({base_webp.stat().st_size / 1024:.1f} KB) | "
        f"size={base_off_img.size} | mean luma: {mean_luma(orig_night_2k):.1f} -> {mean_luma(base_off_img):.1f}"
    )

    lqip_img = base_off_img.resize(LQIP_SIZE, Image.Resampling.LANCZOS)
    lqip_webp = args.web_out / "base_off_lqip.webp"
    lqip_img.save(lqip_webp, format="WEBP", quality=68, method=6)
    print(f"Saved {lqip_webp} ({lqip_webp.stat().st_size / 1024:.1f} KB)")

    delta_moonlight = ImageChops.subtract(orig_night_2k, base_off_img)
    moonlight_webp = args.web_out / "delta_moonlight.webp"
    delta_moonlight.save(moonlight_webp, format="WEBP", quality=90, method=6)
    print(
        f"Saved {moonlight_webp} ({moonlight_webp.stat().st_size / 1024:.1f} KB) | "
        f"mean delta luma={mean_luma(delta_moonlight):.1f}"
    )

    # 3. Single-light passes (if generated)
    deltas: Dict[str, Image.Image] = {}
    delta_tiles: List[Tuple[str, Image.Image]] = []
    lit_tiles: List[Tuple[str, Image.Image]] = []

    for key, label, _ in FIXTURES:
        lit_path = args.source_dir / f"lit_{key}.jpg"
        if not lit_path.exists():
            continue
        lit_2k = upscale_2k(Image.open(lit_path).convert("RGB"))
        delta_img = compute_clean_delta(orig_night_2k, lit_2k)
        deltas[key] = delta_img

        delta_webp = args.web_out / f"delta_{key}.webp"
        delta_img.save(delta_webp, format="WEBP", quality=90, method=6)

        composited = ImageChops.add(base_off_img, delta_img)
        lit_webp = args.web_out / f"lit_{key}.webp"
        composited.save(lit_webp, format="WEBP", quality=92, method=6)

        delta_tiles.append((f"Delta: {label}", delta_img))
        lit_tiles.append((f"Lit: {label}", composited))
        print(
            f"Saved {delta_webp} ({delta_webp.stat().st_size / 1024:.1f} KB) | "
            f"mean delta luma={mean_luma(delta_img):.2f}"
        )

    # 3b. Dedicated 100%-brightness delta passes (if generated)
    for key, label, _ in FIXTURES:
        bright_path = args.source_dir / f"lit_{key}_bright.jpg"
        if not bright_path.exists():
            continue
        bright_2k = upscale_2k(Image.open(bright_path).convert("RGB"))
        bright_delta = compute_clean_bright_delta(orig_night_2k, bright_2k)
        if key == "pendant" and key in deltas:
            bright_delta = align_pendant_skylight_reflection(bright_delta, deltas[key])
        elif key == "floor":
            bright_delta = neutralize_floor_color(bright_delta)

        bright_delta_webp = args.web_out / f"delta_{key}_bright.webp"
        bright_delta.save(bright_delta_webp, format="WEBP", quality=88, method=6)
        print(
            f"Saved {bright_delta_webp} ({bright_delta_webp.stat().st_size / 1024:.1f} KB) | "
            f"mean bright delta luma={mean_luma(bright_delta):.2f}"
        )

    # 4. All 32 combinations when all 5 passes exist
    all_on_img: Image.Image | None = None
    if len(deltas) == len(FIXTURES):
        args.combos_out.mkdir(parents=True, exist_ok=True)
        for old_file in args.combos_out.glob("combo_*.webp"):
            old_file.unlink()

        manifest_combos = []
        for bits in product([0, 1], repeat=len(FIXTURES)):
            bitstr = "".join(str(b) for b in bits)
            active_keys = [FIXTURES[i][0] for i, b in enumerate(bits) if b]
            active_short = [FIXTURES[i][2] for i, b in enumerate(bits) if b]

            comp = base_off_img.copy()
            for k in active_keys:
                comp = ImageChops.add(comp, deltas[k])

            if not active_keys:
                slug = "all_off"
                short_title = "All Lights Off"
                pretty = f"[{bitstr}] All Lights Off"
            elif len(active_keys) == len(FIXTURES):
                slug = "all_on"
                short_title = "All 5 Lights On"
                pretty = f"[{bitstr}] All 5 Lights On"
                all_on_img = comp
            else:
                slug = "_".join(active_keys)
                short_title = " + ".join(active_short)
                pretty = f"[{bitstr}] {short_title}"

            filename = f"combo_{bitstr}_{slug}.webp"
            comp.save(args.combos_out / filename, format="WEBP", quality=92, method=6)
            manifest_combos.append(
                {
                    "bits": bitstr,
                    "active": active_keys,
                    "title": short_title,
                    "label": pretty,
                    "filename": filename,
                    "src": f"/assets/mobile/combinations/{filename}",
                }
            )

        (args.combos_out / "manifest.json").write_text(
            json.dumps(
                {
                    "resolution": {"width": TARGET_SIZE[0], "height": TARGET_SIZE[1]},
                    "fixtures": [
                        {"id": k, "name": label, "short": short} for k, label, short in FIXTURES
                    ],
                    "combinations": manifest_combos,
                },
                indent=2,
            )
        )
        print(f"Saved all {len(manifest_combos)} combinations to {args.combos_out}/")

    # 5. Visual review sheets
    if args.review_out:
        ambient_tiles: List[Tuple[str, Image.Image]] = [
            ("1. Night Reference (100% Ambient)", orig_night_2k),
            ("2. Dimmed Night Base (50% Reduced)", base_off_img),
            ("3. Ambient Delta Pass (delta_moonlight)", delta_moonlight),
        ]
        if morning_img is not None:
            ambient_tiles.append(("4. 2K Summer Morning (1440x2560)", morning_img))

        ambient_grid = make_grid(ambient_tiles, cols=4, tile_w=360, tile_h=640)
        ambient_grid.save(args.review_out / "mobile_ambient_and_day_review.jpg", quality=94)
        print(f"Saved {args.review_out / 'mobile_ambient_and_day_review.jpg'}")

        if delta_tiles:
            d_grid = make_grid(delta_tiles, cols=5, tile_w=288, tile_h=512)
            d_grid.save(args.review_out / "mobile_deltas_review.jpg", quality=94)
        if lit_tiles:
            dimmed_tiles = list(lit_tiles)
            if all_on_img is not None:
                dimmed_tiles.append(("All 5 Lights On (Dimmed Base)", all_on_img))
            l_grid = make_grid(dimmed_tiles, cols=3, tile_w=360, tile_h=640)
            l_grid.save(args.review_out / "mobile_lit_passes_dimmed_review.jpg", quality=94)

            # Also render over the ambient-delta night level (~50% ambient = base_off + 0.55 * delta_moonlight)
            ambient_base = ImageChops.add(
                base_off_img,
                delta_moonlight.point(lambda v: int(round(v * 0.55))),
            )
            ambient_lit_tiles: List[Tuple[str, Image.Image]] = []
            ambient_all_on = ambient_base.copy()
            for key, label, _ in FIXTURES:
                if key in deltas:
                    ambient_lit_tiles.append((f"Lit: {label}", ImageChops.add(ambient_base, deltas[key])))
                    ambient_all_on = ImageChops.add(ambient_all_on, deltas[key])
            if len(deltas) == len(FIXTURES):
                ambient_lit_tiles.append(("All 5 Lights On (Ambient Base)", ambient_all_on))
            a_grid = make_grid(ambient_lit_tiles, cols=3, tile_w=360, tile_h=640)
            a_grid.save(args.review_out / "mobile_lit_passes_ambient_review.jpg", quality=94)


if __name__ == "__main__":
    main()
