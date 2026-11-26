# Branding — Poente Visual Identity (`web/`)

Canonical visual tokens and brand assets for **Poente**. Every screen uses these tokens rather than
ad-hoc hex codes.

## Color palette

Dark-first *Crepúsculo Quente* travel palette with warm obsidian surfaces, ivory text, and a
sunset-terracotta accent:

| Token | CSS Variable | Hex | Role |
|---|---|---|---|
| `twilight-obsidian` | `--color-twilight-obsidian` | `#131210` | Primary page background and foreground on filled accents |
| `warm-slate` | `--color-warm-slate` | `#1c1a18` | Elevated surfaces, cards, panels |
| `dusk-stone` | `--color-dusk-stone` | `#262320` | Raised inputs, hover cards, popovers |
| `warm-ivory` | `--color-warm-ivory` | `#f3efe8` | Primary text and high-emphasis foreground |
| `dusk-sand` | `--color-dusk-sand` | `#b4aca2` | Secondary text, placeholders, muted icons |
| `sunset-terracotta` | `--color-sunset-terracotta` | `#e07a4b` | Primary accent, filled CTAs, active highlights |

Semantic feedback colors (error, success, warning, info) must maintain WCAG AA contrast against
`#131210`, `#1c1a18`, and `#262320`.

## Typography & icons

- **Display font:** `Lora` (`@fontsource/lora`) for the **Poente** wordmark, page titles, and
  editorial trip headers.
- **UI/body font:** `Plus Jakarta Sans` (`@fontsource/plus-jakarta-sans`) loaded with `antialiased`
  rendering and sans-serif fallback.
- **Icon library:** `lucide-react` exclusively — do not mix multiple icon packs.

## Brand assets (`web/public/`)

All brand assets live self-contained inside `web/public/` and are generated from the canonical
vector mark (`logo.svg` — setting sun resting over a quiet horizon and open-journal path lines):

| File | Usage |
|---|---|
| `web/public/logo.svg` | Canonical vector brand mark (header, auth screen, SVG favicon) |
| `web/public/logo.png` | Rasterized high-resolution brand mark (512x512) |
| `web/public/favicon.ico` | Browser tab fallback favicon (multi-size) |
| `web/public/icon-192.png` | Web manifest / installable icon (192x192) |
| `web/public/icon-512.png` | Web manifest / splash icon (512x512) |

When updating the brand mark in the future, update `logo.svg` first and regenerate the raster files
in place so HTML metadata, manifests, and components keep working without path churn.
