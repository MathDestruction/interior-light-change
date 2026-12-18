#!/usr/bin/env python3
"""
Build additive lighting assets and all 32 (2^5) lighting combinations for the
Interactive Interior Lighting Viewer.

Pipeline:
1. Load the dark base image (`base_off_original.jpeg`) and the 5 single-light
   passes (`lit_sconces.jpg`, `lit_floor.jpg`, `lit_pendant.jpg`, `lit_table.jpg`,
   `lit_candle.jpg`).
2. Normalize all images to the exact native 16:9 render resolution (1344x756).
3. Compute sRGB additive delta maps:
       Delta = max(0, Lit - Base) * smooth_energy_gate
   Using sRGB subtraction matches CSS `mix-blend-mode: plus-lighter`
   (`min(1, Base + Delta)`), while the smooth Gaussian energy gate drives
   unlit-region AI/JPEG grain cleanly to pure #000000 without banding.
4. Apply subtle optical glass-translucency refinement to the floor lamp's
   distant window reflection so it blends naturally with the night sky.
5. Export optimized WebP files for the web viewer (`public/assets/lights/`).
6. Export all 32 (2^5) composited lighting combinations (`assets/combinations/`)
   plus a `manifest.json` index.
"""

from __future__ import annotations

import argparse
import json
from itertools import product
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter


FIXTURES: List[Tuple[str, str, str]] = [
    ("sconces", "Linear Wall Sconces", "Sconces"),
    ("floor", "Angled Floor Lamp", "Floor"),
    ("pendant", "Woven Wire Pendant", "Pendant"),
    ("table", "Smoked-Glass Table Lamp", "Table"),
    ("candle", "Glass Candle Lantern", "Candle"),
]

TARGET_SIZE = (2560, 1440)  # Exact 16:9 2K (QHD) render resolution


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def compute_clean_delta(
    base: np.ndarray,
    lit: np.ndarray,
    low_thresh: float = 3.0,
    high_thresh: float = 9.0,
    sigma: float = 3.0,
) -> np.ndarray:
    """Compute a denoised sRGB additive delta map on a pure black background."""
    raw_delta = np.maximum(0.0, lit - base)
    max_channel = np.max(raw_delta, axis=2)

    # Combine smoothed local light energy with direct pinpoint highlight preservation
    # so subtle broad falloffs don't band and sharp glass/window reflections survive intact.
    smooth_energy = gaussian_filter(max_channel, sigma=sigma)
    energy = np.maximum(smooth_energy, max_channel * 0.6)

    gate = smoothstep(low_thresh, high_thresh, energy)[..., np.newaxis]
    clean_delta = raw_delta * gate
    return np.clip(np.round(clean_delta), 0, 255).astype(np.uint8)


def refine_floor_window_reflection(delta_u8: np.ndarray) -> np.ndarray:
    """Soften and attenuate the distant floor-lamp shade reflection in the middle window pane
    so it reads as realistic low-opacity night-glass reflectance rather than an opaque spot."""
    h, w, _ = delta_u8.shape
    delta = delta_u8.astype(np.float32)

    # Smooth feathered mask covering the middle window pane reflection area (resolution-independent)
    mask = np.zeros((h, w), dtype=np.float32)
    mask[int(h * 0.33) : int(h * 0.62), int(w * 0.736) : int(w * 0.923)] = 1.0
    mask = gaussian_filter(mask, sigma=h * 0.016)[..., np.newaxis]

    softened = np.stack(
        [gaussian_filter(delta[..., c], sigma=h * 0.0012) for c in range(3)],
        axis=2,
    ) * 0.52

    refined = delta * (1.0 - mask) + softened * mask
    return np.clip(np.round(refined), 0, 255).astype(np.uint8)


def compute_clean_bright_delta(
    base: np.ndarray,
    lit: np.ndarray,
    low_thresh: float = 3.5,
    high_thresh: float = 11.0,
    sigma: float = 4.5,
    tail_sigma: float = 1.6,
) -> np.ndarray:
    """Compute a denoised sRGB additive delta map for 100%-brightness passes.

    Applies gentle Gaussian smoothing exclusively in faint falloff tails
    (energy < 25) to suppress AI/JPEG speckle while preserving sharp highlights,
    textures, and glass reflections.
    """
    raw_delta = np.maximum(0.0, lit - base)
    max_channel = np.max(raw_delta, axis=2)

    smooth_energy = gaussian_filter(max_channel, sigma=sigma)
    energy = np.maximum(smooth_energy, max_channel * 0.55)

    gate = smoothstep(low_thresh, high_thresh, energy)[..., np.newaxis]

    soft_delta = np.stack(
        [gaussian_filter(raw_delta[..., c], sigma=tail_sigma) for c in range(3)],
        axis=2,
    )
    detail_weight = smoothstep(7.0, 25.0, energy)[..., np.newaxis]
    denoised = raw_delta * detail_weight + soft_delta * (1.0 - detail_weight)

    clean_delta = denoised * gate
    return np.clip(np.round(clean_delta), 0, 255).astype(np.uint8)


def mask_floor_shade_interior(delta_u8: np.ndarray) -> np.ndarray:
    """Keep the unlit floor lamp shade opening dark in the bright sconces pass."""
    h, w, _ = delta_u8.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = w * 0.2725, h * 0.459
    rx, ry = w * 0.0325, h * 0.029
    mask = (((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1.0).astype(np.float32)
    mask = gaussian_filter(mask, sigma=max(3.0, w * 0.004))[..., np.newaxis]
    cleaned = delta_u8.astype(np.float32) * (1.0 - mask)
    return np.clip(np.round(cleaned), 0, 255).astype(np.uint8)


def lock_middle_window_reflection(
    delta_bright_u8: np.ndarray,
    delta_normal_u8: np.ndarray,
    boost_gain: float = 1.35,
) -> np.ndarray:
    """Lock the middle window pane reflection to the exact pixel coordinates of
    the normal pass so crossfading 50% -> 100% produces zero shift or ghosting."""
    h, w, _ = delta_bright_u8.shape
    mask = np.zeros((h, w), dtype=np.float32)
    mask[int(h * 0.24) : int(h * 0.58), int(w * 0.745) : int(w * 0.90)] = 1.0
    mask = gaussian_filter(mask, sigma=max(6.0, w * 0.01))[..., np.newaxis]

    normal_boosted = np.clip(delta_normal_u8.astype(np.float32) * boost_gain, 0.0, 255.0)
    blended = delta_bright_u8.astype(np.float32) * (1.0 - mask) + normal_boosted * mask
    return np.clip(np.round(blended), 0, 255).astype(np.uint8)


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
    padding: int = 16,
    label_h: int = 34,
) -> Image.Image:
    rows = (len(tiles) + cols - 1) // cols
    canvas_w = padding + cols * (tile_w + padding)
    canvas_h = padding + rows * (tile_h + label_h + padding)
    canvas = Image.new("RGB", (canvas_w, canvas_h), (10, 10, 10))
    draw = ImageDraw.Draw(canvas)
    font = load_font(15)

    for idx, (label, img) in enumerate(tiles):
        r, c = divmod(idx, cols)
        x = padding + c * (tile_w + padding)
        y = padding + r * (tile_h + label_h + padding)
        resized = img.resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        canvas.paste(resized, (x, y))
        draw.rectangle([x, y, x + tile_w - 1, y + tile_h - 1], outline=(42, 42, 42), width=1)
        draw.text((x + 4, y + tile_h + 7), label, fill=(225, 225, 225), font=font)

    return canvas


def srgb_to_linear(x: np.ndarray) -> np.ndarray:
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * (x ** (1.0 / 2.4)) - 0.055)


def dim_moonlight_base(base_arr: np.ndarray) -> np.ndarray:
    """Attenuate the cool right-side moonlight spill in linear light to produce a
    deep, low-moonlight dark room base (0% moonlight). Subtracting this base from
    the original reference yields an exact, 0px-aligned additive `delta_moonlight`
    pass that can be smoothly dimmed from 0% to 100%."""
    srgb = np.clip(base_arr / 255.0, 0.0, 1.0)
    lin = srgb_to_linear(srgb)
    h, w, _ = lin.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / w
    yn = yy / h

    # Exterior window glass mask (keeps the night sky/lake a deep atmospheric midnight blue)
    win_mask = np.zeros((h, w), dtype=np.float32)
    top_y = 0.19 - (xn - 0.62) / 0.38 * 0.12
    bot_y = 0.68 + (xn - 0.62) / 0.38 * 0.09
    win_mask[(xn >= 0.62) & (yn >= top_y) & (yn <= bot_y)] = 1.0

    # Exclude foreground table lamp globe & credenza from exterior window mask
    lamp_dist = ((xn - 0.842) / 0.052) ** 2 + ((yn - 0.635) / 0.095) ** 2
    win_mask[lamp_dist < 1.0] = 0.0
    win_mask[(xn > 0.63) & (yn > 0.69)] = 0.0
    win_mask = gaussian_filter(win_mask, sigma=14.0)

    # Directional right-side moonlight spill field (slate floor, credenza, right seating, ceiling)
    right_spill = np.clip((xn - 0.22) / 0.78, 0.0, 1.0) ** 1.15
    floor_boost = np.clip((yn - 0.40) / 0.60, 0.0, 1.0)
    ceil_boost = np.clip((0.28 - yn) / 0.28, 0.0, 1.0) * 0.85
    spill_weight = np.clip(right_spill * (0.48 + 0.52 * np.maximum(floor_boost, ceil_boost)), 0.0, 1.0)

    # Deeper linear attenuation: 0.36x on left interior -> 0.10x on right moonlight spill
    interior_gain = 0.36 - 0.26 * spill_weight
    gain = interior_gain * (1.0 - win_mask) + 0.44 * win_mask

    # Specular highlight rolloff on interior moonlight sheen (floor tiles, credenza top, glass globe)
    luma = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
    spec_rolloff = 1.0 - 0.42 * np.clip((luma - 0.018) / 0.10, 0.0, 1.0) * (1.0 - win_mask) * (0.35 + 0.65 * right_spill)

    dim_lin = lin * (gain * spec_rolloff)[..., np.newaxis]
    return np.clip(np.round(linear_to_srgb(dim_lin) * 255.0), 0, 255).astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build additive light assets and all 32 combinations.")
    parser.add_argument("--source-dir", type=Path, default=Path("assets/source"))
    parser.add_argument("--web-out", type=Path, default=Path("public/assets/lights"))
    parser.add_argument("--combos-out", type=Path, default=Path("assets/combinations"))
    parser.add_argument("--review-out", type=Path, default=None)
    parser.add_argument("--bright-only", action="store_true", help="Only build delta_*_bright.webp assets.")
    args = parser.parse_args()

    args.web_out.mkdir(parents=True, exist_ok=True)
    if not args.bright_only:
        args.combos_out.mkdir(parents=True, exist_ok=True)
    if args.review_out:
        args.review_out.mkdir(parents=True, exist_ok=True)

    # 1. Load & normalize original reference base (used for exact delta extraction)
    orig_base_img = Image.open(args.source_dir / "base_off_original.jpeg").convert("RGB")
    if orig_base_img.size != TARGET_SIZE:
        orig_base_img = orig_base_img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
    orig_base_arr = np.asarray(orig_base_img, dtype=np.float32)

    if args.bright_only:
        for key, _, _ in FIXTURES:
            bright_path = args.source_dir / f"lit_{key}_bright.jpg"
            if not bright_path.exists():
                continue
            bright_img = Image.open(bright_path).convert("RGB")
            if bright_img.size != TARGET_SIZE:
                bright_img = bright_img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
            bright_arr = np.asarray(bright_img, dtype=np.float32)

            bright_delta_u8 = compute_clean_bright_delta(orig_base_arr, bright_arr)
            if key == "sconces":
                bright_delta_u8 = mask_floor_shade_interior(bright_delta_u8)

            normal_delta_path = args.web_out / f"delta_{key}.webp"
            if key in ("sconces", "floor", "pendant") and normal_delta_path.exists():
                normal_img = Image.open(normal_delta_path).convert("RGB")
                if normal_img.size != TARGET_SIZE:
                    normal_img = normal_img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
                normal_u8 = np.asarray(normal_img, dtype=np.uint8)
                gain = 1.38 if key == "pendant" else 1.35
                bright_delta_u8 = lock_middle_window_reflection(bright_delta_u8, normal_u8, boost_gain=gain)

            out_webp = args.web_out / f"delta_{key}_bright.webp"
            Image.fromarray(bright_delta_u8, mode="RGB").save(out_webp, format="WEBP", quality=88, method=6)
            nonzero_pct = (bright_delta_u8.max(axis=2) > 4).mean() * 100.0
            print(
                f"Saved {out_webp} ({out_webp.stat().st_size / 1024:.1f} KB) | "
                f"active area: {nonzero_pct:.1f}% | mean luma: {bright_delta_u8.mean():.2f}"
            )
        return

    # Remove stale combination files from previous fixture counts
    for old_file in args.combos_out.glob("combo_*.webp"):
        old_file.unlink()

    base_arr = dim_moonlight_base(orig_base_arr)
    base_img = Image.fromarray(base_arr.astype(np.uint8), mode="RGB").filter(
        ImageFilter.UnsharpMask(radius=1.2, percent=45, threshold=3)
    )
    base_arr = np.asarray(base_img, dtype=np.float32)

    base_webp = args.web_out / "base_off.webp"
    base_img.save(base_webp, format="WEBP", quality=92, method=6)
    print(f"Saved {base_webp} ({base_webp.stat().st_size / 1024:.1f} KB) | mean luma: {orig_base_arr.mean():.1f} -> {base_arr.mean():.1f}")

    # Lightweight 512px blurred-loading placeholder (LQIP) for instant first paint
    lqip_img = base_img.resize((512, 288), Image.Resampling.LANCZOS)
    lqip_webp = args.web_out / "base_off_lqip.webp"
    lqip_img.save(lqip_webp, format="WEBP", quality=68, method=6)
    print(f"Saved {lqip_webp} ({lqip_webp.stat().st_size / 1024:.1f} KB)")

    # Controllable moonlight additive delta: exact sRGB difference (Original - DeepDarkBase)
    # Adding this layer at opacity p in [0, 1] smoothly restores 0% -> 100% of the original moonlight.
    moonlight_delta_u8 = np.clip(np.round(np.maximum(0.0, orig_base_arr - base_arr)), 0, 255).astype(np.uint8)
    moonlight_delta_img = Image.fromarray(moonlight_delta_u8, mode="RGB")
    moonlight_webp = args.web_out / "delta_moonlight.webp"
    moonlight_delta_img.save(moonlight_webp, format="WEBP", quality=90, method=6)
    print(f"Saved {moonlight_webp} ({moonlight_webp.stat().st_size / 1024:.1f} KB) | peak delta: {moonlight_delta_u8.max()}")

    # 2. Process all 5 single-light passes -> clean delta maps (subtracted against orig_base_arr)
    deltas: Dict[str, np.ndarray] = {}
    delta_imgs: List[Tuple[str, Image.Image]] = []
    lit_imgs: Dict[str, Image.Image] = {}

    for key, label, _ in FIXTURES:
        lit_path = args.source_dir / f"lit_{key}.jpg"
        lit_img = Image.open(lit_path).convert("RGB")
        if lit_img.size != TARGET_SIZE:
            lit_img = lit_img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
        lit_arr = np.asarray(lit_img, dtype=np.float32)

        delta_u8 = compute_clean_delta(orig_base_arr, lit_arr)
        if key == "floor":
            delta_u8 = refine_floor_window_reflection(delta_u8)

        deltas[key] = delta_u8.astype(np.float32)
        delta_pil = Image.fromarray(delta_u8, mode="RGB")
        delta_imgs.append((f"Delta: {label}", delta_pil))

        # Reconstruct exact additive single-light pass so lit_*.webp matches browser compositing 1:1
        exact_lit_u8 = np.clip(np.round(base_arr + deltas[key]), 0, 255).astype(np.uint8)
        exact_lit_img = Image.fromarray(exact_lit_u8, mode="RGB")
        lit_imgs[key] = exact_lit_img

        lit_webp = args.web_out / f"lit_{key}.webp"
        exact_lit_img.save(lit_webp, format="WEBP", quality=92, method=6)

        delta_webp = args.web_out / f"delta_{key}.webp"
        delta_pil.save(delta_webp, format="WEBP", quality=90, method=6)

        nonzero_pct = (delta_u8.max(axis=2) > 0).mean() * 100.0
        print(
            f"Saved {delta_webp} ({delta_webp.stat().st_size / 1024:.1f} KB) | "
            f"active area: {nonzero_pct:.1f}% | peak delta: {delta_u8.max()}"
        )

    # 2b. Dedicated 100%-brightness delta passes (if generated)
    for key, _, _ in FIXTURES:
        bright_path = args.source_dir / f"lit_{key}_bright.jpg"
        if not bright_path.exists():
            continue
        bright_img = Image.open(bright_path).convert("RGB")
        if bright_img.size != TARGET_SIZE:
            bright_img = bright_img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
        bright_arr = np.asarray(bright_img, dtype=np.float32)

        bright_delta_u8 = compute_clean_bright_delta(orig_base_arr, bright_arr)
        if key == "sconces":
            bright_delta_u8 = mask_floor_shade_interior(bright_delta_u8)
        if key in ("sconces", "floor", "pendant") and key in deltas:
            gain = 1.38 if key == "pendant" else 1.35
            bright_delta_u8 = lock_middle_window_reflection(
                bright_delta_u8, deltas[key].astype(np.uint8), boost_gain=gain
            )

        out_webp = args.web_out / f"delta_{key}_bright.webp"
        Image.fromarray(bright_delta_u8, mode="RGB").save(out_webp, format="WEBP", quality=88, method=6)
        nonzero_pct = (bright_delta_u8.max(axis=2) > 4).mean() * 100.0
        print(
            f"Saved {out_webp} ({out_webp.stat().st_size / 1024:.1f} KB) | "
            f"active area: {nonzero_pct:.1f}% | mean luma: {bright_delta_u8.mean():.2f}"
        )

    # 3. Generate all 32 (2^5) additive combinations using exact plus-lighter math
    combo_tiles: List[Tuple[str, Image.Image]] = []
    manifest_combos = []
    all_on_img: Image.Image | None = None

    for bits in product([0, 1], repeat=len(FIXTURES)):
        bitstr = "".join(str(b) for b in bits)
        active_keys = [FIXTURES[i][0] for i, b in enumerate(bits) if b]
        active_short = [FIXTURES[i][2] for i, b in enumerate(bits) if b]

        comp = base_arr.copy()
        for k in active_keys:
            comp += deltas[k]
        comp_u8 = np.clip(np.round(comp), 0, 255).astype(np.uint8)
        comp_img = Image.fromarray(comp_u8, mode="RGB")

        if not active_keys:
            slug = "all_off"
            pretty = f"[{bitstr}] All Lights Off"
            short_title = "All Lights Off"
        elif len(active_keys) == len(FIXTURES):
            slug = "all_on"
            pretty = f"[{bitstr}] All 5 Lights On"
            short_title = "All 5 Lights On"
            all_on_img = comp_img
        else:
            slug = "_".join(active_keys)
            short_title = " + ".join(active_short)
            pretty = f"[{bitstr}] {short_title}"

        filename = f"combo_{bitstr}_{slug}.webp"
        out_path = args.combos_out / filename
        comp_img.save(out_path, format="WEBP", quality=92, method=6)
        combo_tiles.append((pretty, comp_img))
        manifest_combos.append(
            {
                "bits": bitstr,
                "active": active_keys,
                "title": short_title,
                "label": pretty,
                "filename": filename,
                "src": f"/assets/combinations/{filename}",
            }
        )

    manifest_path = args.combos_out / "manifest.json"
    manifest_path.write_text(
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
    print(f"Saved all {len(manifest_combos)} lighting combinations & manifest.json to {args.combos_out}/")

    # 4. Generate visual review images if requested
    if args.review_out:
        base_img.save(args.review_out / "review_base_off.jpg", quality=94)
        for key, _, _ in FIXTURES:
            lit_imgs[key].save(args.review_out / f"review_lit_{key}.jpg", quality=94)
        if all_on_img is not None:
            all_on_img.save(args.review_out / "review_all_on.jpg", quality=94)

        deltas_grid = make_grid(delta_imgs, cols=3, tile_w=540, tile_h=304)
        deltas_grid.save(args.review_out / "review_deltas_grid.jpg", quality=93)

        combos_grid = make_grid(combo_tiles, cols=4, tile_w=440, tile_h=248, padding=12, label_h=30)
        combos_grid.save(args.review_out / "review_all_32_combinations.jpg", quality=92)
        print(f"Saved visual review images to {args.review_out}/")


if __name__ == "__main__":
    main()
