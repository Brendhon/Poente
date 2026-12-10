# AGENTS.md — Poente Web (`web/`)

Frontend of **Poente** (personal travel planner). Single React + TypeScript + Vite + Tailwind CSS
application consuming `api/` with build-time `VITE_*` configuration validated by Zod.

## Router (question -> file)

| Question | File |
|---|---|
| Where does a file belong? Fast placement tree | [docs/guidelines/agent-checklist.md](docs/guidelines/agent-checklist.md) |
| Folder boundaries, import direction, HTTP client & session | [docs/guidelines/architecture.md](docs/guidelines/architecture.md) |
| TypeScript rules, naming, comments, file sizes, Tailwind scale | [docs/guidelines/code-conventions.md](docs/guidelines/code-conventions.md) |
| Component hooks, forms (`useBlocker`/`isDirty`), list/empty states | [docs/guidelines/ui-patterns.md](docs/guidelines/ui-patterns.md) |
| Design system tokens, shared UI kit (`shared/ui/`), UX & a11y rules | [docs/design-system/MASTER.md](docs/design-system/MASTER.md) |
| Palette, typography, icons, and brand assets in `web/public/` | [docs/guidelines/branding.md](docs/guidelines/branding.md) |
| Route constants, lazy loading, guarded/public routes, error boundaries | [docs/guidelines/navigation.md](docs/guidelines/navigation.md) |
| Browser storage wrappers, key naming, sign-out cleanup | [docs/guidelines/storage.md](docs/guidelines/storage.md) |
| Validation gate (`pnpm gate`), Vitest expectations, pre-PR checklist | [docs/guidelines/quality.md](docs/guidelines/quality.md) |
| Fast routing and editorial policy | [docs/guidelines/README.md](docs/guidelines/README.md) |
| Why an area is designed the way it is | [docs/design-notes/README.md](docs/design-notes/README.md) |
| Nginx Docker image, `VITE_*` build args, build/push scripts | [../docs/guidelines/docker-images.md](../docs/guidelines/docker-images.md) |
| Local run and overview (pt-BR) | [README.md](README.md) |

## Invariants

- **Strict layer direction (`app | layouts -> features | pages -> shared`):** `shared/` never
  imports `features/`, `pages/`, `layouts/`, or `app/`; nothing imports `app/`; `model/` stays
  React-free -> `architecture.md`.
- **Single HTTP client:** all API calls live in `features/<feature>/api/` over `shared/api`;
  never call raw `fetch`/`axios` directly -> `architecture.md`.
- **Build-time configuration:** `VITE_APP_URL`, `VITE_API_BASE_URL`, and `VITE_GOOGLE_CLIENT_ID`
  are validated with Zod during `vite build` and read exclusively through
  `shared/environment/runtime-config.ts` (`getRuntimeConfig()`) -> `architecture.md`,
  `../docs/guidelines/docker-images.md`.
- **Classify API errors by `code` and status**, never by parsing or displaying backend `message`
  prose -> `architecture.md`.
- **Centralized routes and storage:** paths come from `shared/routes/routes.ts`; browser storage
  goes through `shared/storage/` wrappers, never raw `localStorage`/`sessionStorage` ->
  `navigation.md`, `storage.md`.
- **Visual identity & design system:** dark-first Poente *Crepúsculo Quente* palette (`#131210`,
  `#1c1a18`, `#262320`, `#f3efe8`, `#b4aca2`, `#e07a4b`), `Lora` + `Plus Jakarta Sans` typography,
  `lucide-react` icons, and shared UI kit rules -> `branding.md`, `docs/design-system/MASTER.md`.

## Working here

- **Gate:** `pnpm gate` (`type-check`, `lint`, `format:check`, `test`, `build`), real output and
  literal test count reported -> `quality.md`.
- **Browser check:** reach screens by clicking from `/`, never typing deep URLs unless no click
  path exists -> skill `browser-check`.
- **Language:** code, comments, docs, and commits in English. Write `web/README.md` and chat in
  pt-BR. Ship every user-facing change with **pt-BR and en parity in the same PR**.
  [UI copy and languages](docs/guidelines/architecture.md#ui-copy-and-languages)
- **Commit only when asked** (skill `commit`); never push automatically.

## Conflict resolution order

1. `web/docs/guidelines/*` win inside their subject (`architecture.md` for layers, `quality.md`
   for gates).
2. `web/docs/design-notes/*` explain why; they never override a guideline.
3. This file routes — it never overrides the source code.
