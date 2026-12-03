# Poente Design System — Master Specification (`web/`)

Global visual, UX, and shared-component source of truth for **Poente** (`web/`). Every UI task
reads this file before building screens or components. If a screen requires deliberate deviations,
add `web/docs/design-system/pages/<page-slug>.md` (page overrides take precedence over this file
for that screen only).

Complements [branding.md](../guidelines/branding.md) (brand primitives and assets) and
[ui-patterns.md](../guidelines/ui-patterns.md) (React forms, `useBlocker`, and list-state traps).

## 1. Visual direction

- **Aesthetic:** *Warm Twilight Travel Journal* (*Crepúsculo Quente*) — calm, editorial dark-first
  workspace with warm obsidian surfaces, generous breathing room, crisp `1px` surface borders, and
  disciplined visual hierarchy.
- **Theme scope:** dark-first exclusive across Phases 1–3. All surfaces, borders, and text use
  semantic CSS custom properties in `web/src/index.css` so future theme expansion never requires
  per-screen rewrites.
- **Accent discipline:** reserve `sunset-terracotta` (`#e07a4b`) for primary CTAs, active
  navigation, and focus emphasis so itinerary content remains easy to scan.
- **Typography & icons:** `Lora` (`@fontsource/lora`, display/headings/wordmark), `Plus Jakarta
  Sans` (`@fontsource/plus-jakarta-sans`, UI/body), and `lucide-react` exclusively. Never use
  emojis as structural UI icons.

## 2. Semantic color tokens (`web/src/index.css`)

Define semantic tokens on top of the brand primitives from [branding.md](../guidelines/branding.md).
Every foreground/background pair below meets WCAG AA (>= 4.5:1 normal text, >= 3:1 UI boundaries)
against `#131210`, `#1c1a18`, and `#262320`:

| Token | Value | Role |
|---|---|---|
| `--color-bg-canvas` | `#131210` (`twilight-obsidian`) | Primary page canvas |
| `--color-bg-surface` | `#1c1a18` (`warm-slate`) | Cards, panels, drawers, dialogs |
| `--color-bg-elevated` | `#262320` (`dusk-stone`) | Raised inputs, hover cards, popovers |
| `--color-border-subtle` | `rgba(243, 239, 232, 0.09)` | Default `1px` card/section separators |
| `--color-border-strong` | `rgba(243, 239, 232, 0.20)` | Inputs, interactive hover borders |
| `--color-text-primary` | `#f3efe8` (`warm-ivory`) | Headings, primary copy, active labels |
| `--color-text-secondary` | `#b4aca2` (`dusk-sand`) | Metadata, helper text, secondary icons |
| `--color-accent-solid` | `#e07a4b` (`sunset-terracotta`) | Primary button/pill fill (pair with `--color-accent-foreground`) |
| `--color-accent-hover` | `#eb8c5f` | Primary button hover fill |
| `--color-accent-foreground` | `#131210` (`twilight-obsidian`) | High-contrast dark label/icon on filled accent surfaces (~6.3:1) |
| `--color-accent-text` | `#eb9167` | Accessible terracotta links, text accents, focus rings on dark surfaces (~6.5:1–7.8:1) |
| `--color-accent-soft` | `rgba(224, 122, 75, 0.16)` | Active tab/chip tint, AI callout tint |
| `--color-success` | `#6ee7a0` | Confirmed actions, booked status (`rgba(110, 231, 160, 0.12)` tint) |
| `--color-warning` | `#f5c451` | Time-overlap warnings, quoted status (`rgba(245, 196, 81, 0.12)` tint) |
| `--color-danger` | `#f28482` | Validation errors, destructive warnings (`#c83e3b` solid destructive CTA with `#ffffff` text) |
| `--color-info` | `#82b4e8` | Informational callouts, active trip badge (`rgba(130, 180, 232, 0.12)` tint) |

> **Contrast rule:** always pair filled `--color-accent-solid` (`#e07a4b`) buttons and pills with
> `--color-accent-foreground` (`#131210`), never `#ffffff` (~2.98:1 contrast fails WCAG AA).

### Activity category visual mapping

Always pair category color with a `lucide-react` icon and pt-BR label (never color alone):

| `ActivityType` | Label (pt-BR) | Foreground token | Soft tint | Default icon (`lucide-react`) |
|---|---|---|---|---|
| `accommodation` | Acomodação | `#e5a3b3` | `rgba(229, 163, 179, 0.11)` | `BedDouble` |
| `transportation` | Transporte | `#8ecae6` | `rgba(142, 202, 230, 0.12)` | `Plane` |
| `food` | Alimentação | `#f4c97a` | `rgba(244, 201, 122, 0.12)` | `Utensils` |
| `leisure` | Lazer | `#7fd4b0` | `rgba(127, 212, 176, 0.12)` | `Compass` |
| `other` | Outro | `#c9c1b6` | `rgba(201, 193, 182, 0.12)` | `Tag` |

## 3. Typography, layout & motion

### Typography scale (`Lora` + `Plus Jakarta Sans`)
- **Wordmark & page title (`h1`):** `font-display` (`Lora`), `text-2xl md:text-3xl font-semibold
  tracking-tight` (`24–30px`; hero display up to `2.625rem` on `/login`)
- **Section / dialog / trip header (`h2`):** `font-display` (`Lora`), `text-lg md:text-xl
  font-semibold` (`18–20px`)
- **Card / activity title (`h3`):** `font-sans` (`Plus Jakarta Sans`), `text-base font-medium`
  (`16px`)
- **Body:** `font-sans`, `text-sm leading-relaxed` (`14px`, comfortable scan density for
  itineraries)
- **Caption / metadata / badge:** `font-sans`, `text-xs font-medium` (`12px`)
- Keep heading levels sequential (`h1 -> h2 -> h3`) per screen and limit long-form prose/forms to
  readable measure (`max-w-2xl` / `max-w-3xl`).

### Layout, spacing & layers
- **4/8px spacing rhythm:** `gap-2` (8px), `gap-4` (16px), `gap-6` (24px), `gap-8` (32px).
- **App container:** `max-w-7xl mx-auto px-4 md:px-6 lg:px-8` for workspaces. Inner pages use
  `mx-auto flex w-full flex-1 flex-col gap-6` with one of two widths: `max-w-5xl` when the page has
  a section nav or a second column (profile, saved traveler, trip and activity forms, trip
  settings), `max-w-3xl` for single-column pages (travelers, sharing, calendar, onboarding).
- **Page header:** inner pages open with `PageHeader`. Back navigation is the arrow-only
  `BackLink` beside the `h1`; its `label` names the destination ("Voltar ao roteiro") and doubles
  as the hover/focus hint. Back links into the itinerary carry `view` and `day` from the current
  URL so the traveler returns to the same view.
- **Section forms:** split long edit forms into sections with `SectionNav` on wide screens and a
  `ChoiceMenu` on mobile (profile, trip settings, saved traveler). Create flows whose required
  fields fit one screen (new trip, new activity) stay on one screen with disclosures. On a page,
  the nav and the active section are separate cards (section title as `h2`) and the actions sit
  below on the canvas. Inside a dialog, the dialog is the only surface: no nested cards or
  bordered nav. On an invalid save, switch to the section holding the first invalid field.
- **Border radii:** `rounded-lg` (inputs/buttons), `rounded-xl` (cards/banners), `rounded-2xl`
  (dialogs/sheets), `rounded-full` (status pills/avatars).
- **Z-index scale:** `z-10` sticky headers/day labels, `z-20` floating controls, `z-30` side
  drawers/sheets, `z-40` modal dialogs + scrim (`bg-black/60 backdrop-blur-[2px]`), `z-50` toasts.
- **Motion:** `150–200ms` transitions on `color`, `background-color`, `border-color`, `opacity`,
  and `transform` only — never animate layout bounds (`width`/`height`/`top`). Respect
  `prefers-reduced-motion` (`motion-reduce:transition-none motion-reduce:animate-none`).
- **Reusable surface & motion utilities (`web/src/index.css`):**
  - `.poente-glass-surface`: restrained frosted dark warm surface (`backdrop-filter: blur(14px)`,
    soft ambient shadow, whisper-quiet `border-subtle`) for focused auth cards and overlays. Prefer
    tonal layering over nested hard borders, glowing top hairlines, or decorative dot-grids so
    surfaces feel calm and editorial rather than synthetic.
  - `.poente-horizon-glow`: very subtle ambient radial depth (`<= 14%` opacity) using brand
    `sunset-terracotta` / twilight `info` hues (pure CSS, GPU-composited, always `aria-hidden="true"`).
  - `.poente-enter` + `.poente-enter-delay-{1,2,3}`: smooth `380ms` staggered entrance animating
    only `opacity` and `translateY`, automatically disabled under `prefers-reduced-motion`.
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
  `PageHeader` + `BackLink` (inner page title row), `FormActions` (form and dialog action row),
  `SectionNav` (wide-screen section list),
  and authenticated `AppShell` header/layout.
- **On-demand expansion:** build feature-specific UI in `features/<feature>/ui/` first; promote to
  `shared/ui/` when a pattern is reused across features or reaches 3+ call sites (e.g., `Tabs`,
  `Drawer/Sheet`, `Tooltip`, `Toast` added in the task that first needs them).

## 5. UX & accessibility invariants (pre-delivery checklist)

Verify every UI change against these checks before running `browser-check`:

- **Touch & keyboard:** interactive controls meet >= `44x44px` touch target on mobile (`390x844`),
  preserve logical Tab order, and render visible focus rings (`focus-visible:outline-none
  focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2
  focus-visible:ring-offset-bg-canvas`).
- **Icons & labels:** decorative icons beside text carry `aria-hidden="true"`; icon-only buttons
  declare an explicit pt-BR `aria-label` (and `aria-expanded` / `aria-pressed` when stateful).
- **Forms & feedback:** every input has an associated `<label>`, validation errors announce via
  `role="alert"` / `aria-live="polite"`, destructive actions use `ConfirmDialog` (never
  `window.confirm`), and async buttons disable with a spinner while pending.
- **Action order:** every form and dialog action row uses `FormActions`, right-aligned with the
  secondary action first and the primary last, so the primary sits rightmost on wide screens and
  on top when the row stacks on mobile.
- **Four list states:** loading skeleton (no CLS), error + retry, empty workspace with primary CTA,
  and distinct "no filter matches" with "Limpar filtros".
- **Mobile discipline:** zero horizontal overflow (`scrollWidth <= innerWidth`) at `390x844`, and
  sticky headers/sheets never obscure focused controls or bottom content.
