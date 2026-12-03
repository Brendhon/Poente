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

All brand assets live self-contained inside `web/public/` and derive from the canonical vector mark
(`logo.svg` — setting sun resting over a quiet horizon and open-journal path lines):

| File | Usage |
|---|---|
| `web/public/logo.svg` | Canonical vector brand mark (header, auth screen, SVG favicon) |
| `web/public/logo.png` | Rasterized transparent-corner brand mark (512×512) |
| `web/public/favicon.ico` | Browser tab fallback favicon (16×16, 32×32, 48×48) |
| `web/public/icon-192.png` | Web manifest standard icon (`purpose: "any"`, 192×192) |
| `web/public/icon-512.png` | Web manifest splash icon (`purpose: "any"`, 512×512) |
| `web/public/apple-touch-icon.png` | iOS home-screen icon (180×180 opaque full-bleed RGB, no rounded transparency) |
| `web/public/icon-maskable-192.png` | Android adaptive manifest icon (`purpose: "maskable"`, 192×192 opaque full-bleed, artwork inside 80% safe zone) |
| `web/public/icon-maskable-512.png` | Android adaptive manifest icon (`purpose: "maskable"`, 512×512 opaque full-bleed, artwork inside 80% safe zone) |
| `web/public/og-image.png` | Default Open Graph / Twitter share preview card (1200×630 opaque RGB) |
| `web/public/og-itinerary.png` | Shared itinerary Open Graph / Twitter preview card for `/itinerary` (1200×630 opaque RGB) |

Invariants when updating brand assets:
- Never give `apple-touch-icon.png`, `icon-maskable-*.png`, or `og-*.png` transparent corners: iOS and Android apply their own masks, and transparent maskable icons cause Android launchers to wrap the mark in a white circle.
- Keep all critical maskable artwork inside the centered 80% diameter safe-zone circle.
- Keep `og-*.png` payloads well below 300 KB so strict messenger crawlers (WhatsApp) never time out or drop the preview card.
- Update `logo.svg` first and regenerate the raster files in place so HTML metadata, manifests, and components keep working without path churn.
