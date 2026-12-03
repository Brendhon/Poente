# UI Patterns — Components, Forms & Lists (`web/`)

High-signal UI conventions and React traps for **Poente**. Complements
[architecture.md](architecture.md) and [code-conventions.md](code-conventions.md).

## Component split & hooks

- Keep helpers in the same file while readable; extract pure helpers to colocated `*.ts` when
  tested or reused. Foundational cross-app UI primitives live in `shared/ui/` per
  [../design-system/MASTER.md](../design-system/MASTER.md) (using Radix UI for
  accessibility-critical overlays/controls); promote feature-specific UI to `shared/ui/` only
  across 3+ call sites or multiple features.
- Use `useEffect` **only** for external side effects (subscriptions, timers, imperative browser
  sync). Never use `useEffect` to compute state that can be derived during render.
- Always tear down listeners, timers, and pending requests (`AbortController`).
- Use `useMemo` / `useCallback` only for a real measured or referential need, not reflexively.
- External links use real `<a href target="_blank" rel="noopener noreferrer">` with accessible
  indication when opening a new tab.

## Forms

- **Create/edit belongs on its own page** (`/<resource>/new`, `/<resource>/edit/:id`); reserve
  dialogs for destructive confirmations or single-step inline actions (never `window.confirm`).
- Start with the fields needed to save. Group additional fields by purpose and use disclosures
  for optional work that can be skipped. Use a guided sequence when later choices depend on
  earlier answers. Show progress and preserve values when moving between steps.
- For repeatable records, show a list with an explicit add action and edit one record at a time.
- Keep field order consistent across breakpoints. Use a second desktop column for related
  context or optional sections when the primary fields fit a readable measure.
- Put form actions in `FormActions`: secondary (Cancelar, Descartar) first, primary last. Never
  hand-roll the row or left-align it.
- Back navigation uses `PageHeader`'s `back` (arrow-only `BackLink`) with a label naming the
  destination; carry the itinerary `view`/`day` or the profile section hash so the user lands
  where they left. Surfaces for sectioned forms follow
  [../design-system/MASTER.md](../design-system/MASTER.md) (page cards vs dialog).
- Reveal sections with invalid inputs on submit. Focus a single invalid input directly or link
  multiple errors from a focusable summary while retaining the inline errors.
- Use `react-hook-form` + `zodResolver` for multi-field forms (with `noValidate` on `<form>` so
  Zod owns validation); simple single-input filters can stay controlled via `useState`.
- Keep validation schemas in `features/<feature>/model/` so they stay testable without React.
- **Unsaved changes guard (`useBlocker`):**
  - Guard all navigation exits via React Router's `useBlocker` inside the form hook/controller,
    not only the Cancel/Back button.
  - **Read `isDirty` during render** (e.g. `const { errors, isDirty } = formState`). React Hook
    Form's `formState` is a Proxy that only starts tracking `isDirty` once accessed in render;
    reading it only inside a click callback leaves it stuck at `false` on the first navigation
    attempt.
  - Call `allowNextNavigation()` immediately before navigating away after a successful save so
    the user is not prompted to discard changes that were just persisted.
- Disable submit during pending requests and replace the action icon with a spinning loader.
- Use `autoFocus` on the first input in create mode only, never in edit mode.
- Keep field help short and aligned: show dynamic/validation hints below the input and static
  explanations behind an accessible focusable/hover tooltip.

## Lists, filters & empty states

- **Distinguish all four states explicitly:**
  1. **Loading:** skeleton placeholders reserving layout height (avoid bare spinners and CLS).
  2. **Error:** clear error state with an explicit retry action.
  3. **Empty (no records exist yet):** dedicated empty message with a primary create CTA.
  4. **No filter matches:** distinct message with a "Limpar filtros" action — never show the
     generic empty-workspace state when filters hide existing trips/activities.
- Never allow page-level horizontal overflow (`scrollWidth <= innerWidth` on mobile `390x844`).
- Keep interactive touch targets >= 44px on mobile, visible keyboard focus rings, and never rely
  on color alone to convey status.
