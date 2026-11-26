# Branding — Afora Visual Identity (`web/`)

Canonical visual tokens and brand assets for **Afora**. Every screen uses these tokens rather than
ad-hoc hex codes.

## Color palette

Dark-first travel palette with high-contrast neutral text and a violet accent:

| Token | CSS Variable | Hex | Role |
|---|---|---|---|
| `midnight-blue` | `--color-midnight-blue` | `#0d1b2a` | Primary page background |
| `slate-dark` | `--color-slate-dark` | `#1b263b` | Elevated surfaces, cards, panels |
| `parchment-white` | `--color-parchment-white` | `#e0e1dd` | Primary text and high-emphasis foreground |
| `mist-gray` | `--color-mist-gray` | `#a9b4c2` | Secondary text, placeholders, muted icons |
| `royal-purple` | `--color-royal-purple` | `#8443a4` | Primary accent, focus rings, active highlights |

Semantic feedback colors (error, success, warning) must maintain WCAG AA contrast against both
`#0d1b2a` and `#1b263b`.

## Typography & icons

- **Primary font:** `Poppins` (loaded cleanly with `antialiased` rendering and sans-serif fallback).
- **Icon library:** `lucide-react` exclusively — do not mix multiple icon packs.

## Brand assets (`web/public/`)

All brand assets live self-contained inside `web/public/`:

| File | Usage |
|---|---|
| `web/public/logo.png` | Application header / auth brand mark |
| `web/public/favicon.ico` | Browser tab favicon |
| `web/public/icon-192.png` | Web manifest / installable icon (192x192) |
| `web/public/icon-512.png` | Web manifest / splash icon (512x512) |

When replacing the brand mark in the future, replace these files in place so HTML metadata,
manifests, and components keep working without path churn.
