# Lakeside Interior — Interactive Lighting Viewer

A full-bleed, desktop-first interactive architectural lighting viewer built with **React, Vite, Tailwind CSS, and Framer Motion**. Explore a dark lakeside living room in 2K (`2560×1440`, 16:9) and independently toggle or dim 5 interior fixtures plus ambient lakeside moonlight in real time using physically additive light-pass compositing.

## Features

- **2K Additive Light-Pass Compositing**: Stacks a deep dark room base (`base_off.webp`) with 5 isolated fixture delta maps and a controllable `delta_moonlight.webp` pass using `mix-blend-mode: plus-lighter` (with `screen` fallback).
- **2-Stage Brightness & Filmic Boost (`5%–100%`)**:
  - `0% → 50%` drives the primary additive pass from `0 → 1.0` (`50%` = full balanced lighting pass).
  - `50% → 100%` layers a `1.2px`-blurred `screen` boost pass for punchy midtone luminance without harsh filament clipping or grain amplification.
- **Hidden-Until-Hover Circular Dimmer Hotspots**:
  - Hover any fixture to reveal a circular progress ring with a moving circular tab along its circumference.
  - **Click**: Toggle ON/OFF with an expanding ripple pulse and synthesized mechanical switch click.
  - **Click & Hold**: Smoothly ramps brightness; holding again reverses direction.
  - **Scroll Wheel**: Adjust brightness in `5%` increments directly over any fixture or dock button.
- **Floating Glassmorphic Control Dock**:
  - Bespoke line icons for all 5 fixtures with mini circular brightness rings.
  - **Global Master Power** (`OFF` / mixed → `All ON`; `All ON` → `All OFF`).
  - Independent **Moonlight Ambient Dimmer** (`0%–100%`, defaults to `15%`).
  - Synthesized Web Audio API mechanical switch click + mute toggle (`M`).
- **Blurred 512px LQIP Loading Transition**: Paints a `3.2 KB` blurred `512×288` placeholder immediately with an architectural circular loading ring while all 2K layers preload and decode, then dissolves cleanly into the sharp scene.

## Fixtures & Shortcuts

| Key | Fixture | Effect |
| :---: | :--- | :--- |
| `1` | Linear Wall Sconces | Warm-white vertical grazing wash on charred timber + window reflection |
| `2` | Angled Floor Lamp | Crisp neutral reading pool over armchair & sofa + subtle glass reflection |
| `3` | Woven Wire Pendant | Warm amber ambient glow with woven lattice ceiling shadows |
| `4` | Smoked-Glass Table Lamp | Localized amber filament glow on credenza + window reflection |
| `5` | Glass Candle Lantern | Soft candlelight with internal wax subsurface scattering |
| `Space` | Master Power | Toggle all 5 interior fixtures |
| `M` | Audio Mute | Mute / unmute mechanical switch click |

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Asset Pipeline

Reproducible asset generation lives in `scripts/build_light_assets.py`. It processes the source passes in `assets/source/` into:

- `public/assets/lights/` — 2K (`2560×1440`) `base_off.webp`, `base_off_lqip.webp` (`512×288`), `delta_moonlight.webp`, and the 5 `delta_*.webp` maps (`~386 KB` total).
- `assets/combinations/` — All 32 (`2^5`) standalone composited WebP combinations (`00000` → `11111`) plus `manifest.json`.

To regenerate all lighting assets:

```bash
uv run --with pillow --with numpy --with scipy python3 scripts/build_light_assets.py
```