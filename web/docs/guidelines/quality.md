# Quality — Frontend Validation Gate & Tests (`web/`)

## The gate

Single broad validation command from `web/` (`type-check`, `lint`, `format:check`, `test`,
`build`, stopping at the first failure):

```bash
pnpm gate
```

Run individual scripts while iterating (`pnpm type-check`, `pnpm lint`, `pnpm test`, `pnpm build`)
and the full `pnpm gate` before finishing. Always paste real command output and report the literal
Vitest test count. Never claim done on a partial gate.

## Test expectations

- Prioritize unit tests for `features/*/model/`, `shared/model/`, `shared/api/`, and critical
  hooks.
- Keep tests colocated (`*.test.ts` / `*.test.tsx`).
- Prefer fast pure-logic tests in the default node environment; opt into DOM testing only where
  behavior genuinely depends on browser/DOM APIs.
- Never report `0` tests as "tests passed" — always state the actual count.

## Pre-PR checklist

- Focused scope with no unrelated refactors or reformatting.
- Strict TypeScript with no unjustified `any`.
- Side effects clean up properly (`AbortController`, event listeners, timers).
- Layer boundaries respected ([architecture.md](architecture.md)).
- Naming, comments, and styling aligned ([code-conventions.md](code-conventions.md),
  [branding.md](branding.md)).
- Routes and storage rules followed ([navigation.md](navigation.md), [storage.md](storage.md)).
- Accessibility and mobile responsiveness verified via Chrome DevTools MCP (`browser-check` skill)
  for every visible UI change (never concurrently with `pnpm gate`).
- Motion honors `prefers-reduced-motion` and animates `opacity`/`transform` only.

## Pre-commit hooks

Never bypass git hooks (`--no-verify`). Fix lint or formatting failures at the source.
