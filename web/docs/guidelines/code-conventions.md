# Code Conventions — Poente Web (`web/`)

## TypeScript

- `strict: true` is mandatory; do not add `.js` application files.
- Prefer `interface` for object shapes, API DTOs, and component props.
- Prefer `type` for unions, intersections, and mapped types.
- Avoid `any`; narrow `unknown` or use generics.

## Comments

Default to none. Code that requires a paragraph to explain usually needs clearer naming.

- Document **traps only**: non-obvious constraints, browser/library quirks, or ordering invariants
  whose removal would reintroduce a bug.
- Keep comments tense-free in **English**, 1–3 lines max.
- Never narrate code, restate diffs, or record history/dates/counts.

## Naming

- `camelCase`: variables, functions, methods.
- `useCamelCase`: custom hooks and hook files (`useTripFilters.ts`).
- `PascalCase`: React components, interfaces, types, component files (`TripCard.tsx`).
- `kebab-case`: non-UI `.ts` modules and multi-word folders (`error-reader.ts`).
- `UPPER_SNAKE_CASE`: semantic constants.

## Files and imports

- Colocate feature code by concern (`pages`, `ui`, `hooks`, `model`, `api`).
- Expose a feature's cross-feature surface explicitly via `index.ts`.
- Prefer path aliases (`@/app/*`, `@/features/*`, `@/shared/*`, `@/layouts/*`) over deep relative
  parent traversals (`../../../`).
- Preferred file size: ~80–150 lines; split when readability or testability drops, never
  preemptively into trivial one-line wrappers.

## Styling

- Use Tailwind CSS semantic scale (`text-sm`, `gap-3`, `p-4`) and brand tokens defined in
  [branding.md](branding.md).
- Every token in the `@theme` block of `src/index.css` is already a Tailwind utility
  (`--color-info` -> `text-info`, `bg-info-soft`, `border-danger/30`; `--color-bg-canvas` ->
  `bg-bg-canvas`, `ring-offset-bg-canvas`). Never write `[var(--color-*)]` in class names; use
  arbitrary values only for what `@theme` does not define.
- Prefer CSS flex/grid over JavaScript layout measurement.
- Prefer `rem`/`em` over arbitrary pixel values unless an explicit design constraint requires `px`.
- Respect `prefers-reduced-motion` and animate `opacity`/`transform` only.
