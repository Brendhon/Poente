# Afora Design System — Master Specification (`web/`)

Global visual, UX, and shared-component source of truth for **Afora** (`web/`). Every UI task
reads this file before building screens or components. If a screen requires deliberate deviations,
add `web/docs/design-system/pages/<page-slug>.md` (page overrides take precedence over this file
for that screen only).

Complements [branding.md](../guidelines/branding.md) (brand primitives and assets) and
[ui-patterns.md](../guidelines/ui-patterns.md) (React forms, `useBlocker`, and list-state traps).

## 1. Visual direction

- **Aesthetic:** *Dark Travel Journal* — calm, modern editorial dark-first workspace with generous
  breathing room, crisp `1px` surface borders, and disciplined visual hierarchy.
- **Theme scope:** dark-first exclusive across Phases 1–3. All surfaces, borders, and text use
  semantic CSS custom properties in `web/src/index.css` so future theme expansion never requires
  per-screen rewrites.
- **Accent discipline:** reserve `royal-purple` (`#8443a4`) for primary CTAs, active navigation,
  and focus emphasis so itinerary content remains easy to scan.
- **Typography & icons:** `Poppins` (`@fontsource/poppins`) and `lucide-react` exclusively. Never
  use emojis as structural UI icons.

## 2. Semantic color tokens (`web/src/index.css`)

Define semantic tokens on top of the brand primitives from [branding.md](../guidelines/branding.md).
Every foreground/background pair below meets WCAG AA (>= 4.5:1 normal text, >= 3:1 UI boundaries)
against both `#0d1b2a` and `#1b263b`:

| Token | Value | Role |
|---|---|---|
| `--color-bg-canvas` | `#0d1b2a` (`midnight-blue`) | Primary page canvas |
| `--color-bg-surface` | `#1b263b` (`slate-dark`) | Cards, panels, drawers, dialogs |
| `--color-bg-elevated` | `#24344d` | Raised inputs, hover cards, popovers |
| `--color-border-subtle` | `rgba(224, 225, 221, 0.10)` | Default `1px` card/section separators |
| `--color-border-strong` | `rgba(224, 225, 221, 0.22)` | Inputs, interactive hover borders |
| `--color-text-primary` | `#e0e1dd` (`parchment-white`) | Headings, primary copy, active labels |
| `--color-text-secondary` | `#a9b4c2` (`mist-gray`) | Metadata, helper text, secondary icons |
| `--color-accent-solid` | `#8443a4` (`royal-purple`) | Primary button/pill fill (pair with `#ffffff` / `#e0e1dd` text) |
| `--color-accent-hover` | `#9652b8` | Primary button hover fill |
| `--color-accent-text` | `#c89be0` | Accessible violet links, text accents, focus rings on dark surfaces |
| `--color-accent-soft` | `rgba(132, 67, 164, 0.18)` | Active tab/chip tint |
| `--color-success` | `#4ade80` | Confirmed actions, booked status (`rgba(74, 222, 128, 0.12)` tint) |
| `--color-warning` | `#fbbf24` | Time-overlap warnings, quoted status (`rgba(251, 191, 36, 0.12)` tint) |
| `--color-danger` | `#f87171` | Validation errors, destructive warnings (`#dc2626` solid destructive CTA with `#ffffff` text) |
| `--color-info` | `#60a5fa` | Informational callouts, active trip badge (`rgba(96, 165, 250, 0.12)` tint) |

> **Contrast trap:** never use `#8443a4` (`royal-purple`) as normal body/link text directly on
> `#0d1b2a` or `#1b263b` (~2.2:1 contrast). Use `--color-accent-text` (`#c89be0`) for text/icons on
> dark surfaces and `--color-accent-solid` (`#8443a4`) for filled buttons/pills with light text.

### Activity category visual mapping

Always pair category color with a `lucide-react` icon and pt-BR label (never color alone):

| `ActivityType` | Label (pt-BR) | Foreground token | Soft tint | Default icon (`lucide-react`) |
|---|---|---|---|---|
| `accommodation` | Acomodação | `#c4b5fd` | `rgba(196, 181, 253, 0.12)` | `BedDouble` |
| `transportation` | Transporte | `#7dd3fc` | `rgba(125, 211, 252, 0.12)` | `Plane` |
| `food` | Alimentação | `#fcd34d` | `rgba(252, 211, 77, 0.12)` | `Utensils` |
| `leisure` | Lazer | `#6ee7b7` | `rgba(110, 231, 183, 0.12)` | `Compass` |
| `other` | Outro | `#cbd5e1` | `rgba(203, 213, 225, 0.12)` | `Tag` |

## 3. Typography, layout & motion

### Typography scale (`Poppins`)
- **Page title (`h1`):** `text-2xl md:text-3xl font-semibold tracking-tight` (`24–30px`)
- **Section / day header (`h2`):** `text-lg md:text-xl font-semibold` (`18–20px`)
- **Card / activity title (`h3`):** `text-base font-medium` (`16px`)
- **Body:** `text-sm leading-relaxed` (`14px`, comfortable scan density for itineraries)
- **Caption / metadata / badge:** `text-xs font-medium` (`12px`)
- Keep heading levels sequential (`h1 -> h2 -> h3`) per screen and limit long-form prose/forms to
  readable measure (`max-w-2xl` / `max-w-3xl`).

### Layout, spacing & layers
- **4/8px spacing rhythm:** `gap-2` (8px), `gap-4` (16px), `gap-6` (24px), `gap-8` (32px).
- **App container:** `max-w-7xl mx-auto px-4 md:px-6 lg:px-8` for workspaces; `max-w-2xl mx-auto`
  for focused create/edit forms.
- **Border radii:** `rounded-lg` (inputs/buttons), `rounded-xl` (cards/banners), `rounded-2xl`
  (dialogs/sheets), `rounded-full` (status pills/avatars).
- **Z-index scale:** `z-10` sticky headers/day labels, `z-20` floating controls, `z-30` side
  drawers/sheets, `z-40` modal dialogs + scrim (`bg-black/60 backdrop-blur-[2px]`), `z-50` toasts.
- **Motion:** `150–200ms` transitions on `color`, `background-color`, `border-color`, `opacity`,
  and `transform` only — never animate layout bounds (`width`/`height`/`top`). Respect
  `prefers-reduced-motion` (`motion-reduce:transition-none motion-reduce:animate-none`).
- **Reusable surface & motion utilities (`web/src/index.css`):**
  - `.afora-glass-surface`: restrained frosted dark surface (`backdrop-filter: blur(14px)`, soft
    ambient shadow, whisper-quiet `border-subtle`) for focused auth cards and overlays. Prefer tonal
    layering over nested hard borders, glowing top hairlines, or decorative dot-grids so surfaces
    feel calm and editorial rather than synthetic.
  - `.afora-aurora-blob`: very subtle ambient radial depth (`<= 16%` opacity) using brand
    `royal-purple` / `info` hues (pure CSS, GPU-composited, always `aria-hidden="true"`).
  - `.afora-enter` + `.afora-enter-delay-{1,2,3}`: smooth `380ms` staggered entrance animating only
    `opacity` and `translateY`, automatically disabled under `prefers-reduced-motion`.
- **Cross-origin dark-mode iframe trap:** because `html` sets `color-scheme: dark`, Chromium paints
  an opaque white backdrop behind cross-origin light iframes (such as Google Identity Services
  `renderButton`). Wrap third-party light iframes in a tight container with
  `style={{ colorScheme: 'light' }}` so no white fringe bleeds around rounded button corners.

## 4. Shared UI component architecture (`web/src/shared/ui/`)

All reusable cross-feature UI primitives live under `web/src/shared/ui/` (never importing from
`features/`, `pages/`, `layouts/`, or `app/`):

- **Styling foundation:** Tailwind CSS utility classes composed through `shared/ui/cn.ts`
  (`clsx` + `tailwind-merge`). Components accept `variant`, `size`, and `className` props and
  prefer compound structure (`Card`, `CardHeader`, `CardContent`, `CardFooter`).
- **Radix UI for accessibility-critical primitives:** use headless `@radix-ui/react-*` primitives
  strictly where keyboard traversal, focus trapping, ARIA states, and portal layering are easy to
  get wrong by hand (`Dialog`, `Drawer/Sheet`, `Tooltip`, `Tabs`, `DropdownMenu`). Keep pure
  presentational controls (`Button`, `Input`, `Badge`, `Card`, `Skeleton`) dependency-free.
- **Core foundation kit (`AF-16`):** `cn`, `Button`, `Field` (`Input`, `Textarea`, `Select`, inline
  hint & error with `aria-describedby` / `role="alert"`), `Card`, `Badge`, `ConfirmDialog`,
  `Skeleton`, `StateFeedback` (unified error+retry, empty workspace, and no-filter-matches views),
  and authenticated `AppShell` header/layout.
- **On-demand expansion:** build feature-specific UI in `features/<feature>/ui/` first; promote to
  `shared/ui/` when a pattern is reused across features or reaches 3+ call sites (e.g., `Tabs`,
  `Drawer/Sheet`, `Tooltip`, `Toast` added in the task that first needs them).

## 5. UX & accessibility invariants (pre-delivery checklist)

Verify every UI change against these checks before running `browser-check`:

- **Touch & keyboard:** interactive controls meet >= `44x44px` touch target on mobile (`390x844`),
  preserve logical Tab order, and render visible focus rings (`focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2
  focus-visible:ring-offset-[var(--color-bg-canvas)]`).
- **Icons & labels:** decorative icons beside text carry `aria-hidden="true"`; icon-only buttons
  declare an explicit pt-BR `aria-label` (and `aria-expanded` / `aria-pressed` when stateful).
- **Forms & feedback:** every input has an associated `<label>`, validation errors announce via
  `role="alert"` / `aria-live="polite"`, destructive actions use `ConfirmDialog` (never
  `window.confirm`), and async buttons disable with a spinner while pending.
- **Four list states:** loading skeleton (no CLS), error + retry, empty workspace with primary CTA,
  and distinct "no filter matches" with "Limpar filtros".
- **Mobile discipline:** zero horizontal overflow (`scrollWidth <= innerWidth`) at `390x844`, and
  sticky headers/sheets never obscure focused controls or bottom content.
