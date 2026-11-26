---
name: study-docs
description: >-
  Lightweight product planning, local task tracker/backlog (docs/planning/), and focused
  technical studies (docs/studies/<topic>/study.md) for Poente. Use when planning product scope,
  MVP phases, user flows, breaking work into AF-## tasks with acceptance criteria, or comparing
  concrete technical alternatives before implementing.
---

# Poente — Lean Product Planning & Technical Studies

Keep planning clear, concise, and free of corporate ceremony. Always discuss with the user in
**pt-BR**; write the resulting files under `docs/**` in **English** (per root `AGENTS.md`).

Templates live in `./templates/`. Copy the matching template and strip HTML comments before
finishing.

## Two lean modes

### Mode 1: Product Planning & Local Backlog (`docs/planning/`)

Use when defining product scope, MVP cuts, journeys, or breaking features into an executable
development checklist and local task tracker.

1. **Ground in source:** read `AGENTS.md`, `docs/product/*`, and inspect `api/` and `web/` so
   nothing contradicts the existing scaffold.
2. **Interview first (in pt-BR):** ask focused, short batches of questions to lock down:
   - MVP cut vs. later phases;
   - core screens, user flows, and edge cases;
   - data/contract decisions that unblock the next phase.
   Only surface technical trade-offs that actually matter (2–3 viable options with a clear ✅
   recommendation).
3. **Write lean outputs (only after user alignment):**
   - **Update `docs/product/*` in place** with finalized product decisions (rewrite affected
     sections; never append changelog notes).
   - **Create/update `docs/planning/`** using `./templates/planning-readme.md` and
     `./templates/backlog.md`:
     - `docs/planning/README.md`: phase overview (MVP -> Phase 2 -> Phase 3), execution order,
       and progress summary.
     - `docs/planning/backlog.md` (split into `phase-01-<name>.md`, `phase-02-<name>.md` only if
       it grows past ~150 lines): numbered tasks (`AF-01`, `AF-02`...) with checkbox (`[ ]`/`[x]`),
       scope (`api`, `web`, `deploy`, or `vertical`), 1–2 line goal, dependencies, and 3–5
       verifiable acceptance criteria.
4. **Stable IDs:** once an `AF-##` task ID exists, never renumber it; append new tasks at the end.

### Mode 2: Focused Technical Study (`docs/studies/<topic>/study.md`)

Use **only** when a specific technical decision has genuine trade-offs worth recording before
coding. One single file — no multi-document sprawl.

- Built from `./templates/study.md`:
  - **Context & restrictions** (what is infeasible and why — impossible options stay out of tables);
  - **Viable alternatives** (`Option | Pros | Cons` with ✅ on the recommended option);
  - **Decision (`D01`, `D02`...)** + target contracts/impacts + reopening trigger;
  - **Risks / `UNVERIFIED` items** and verified `file:line` evidence.

## Editorial rules

1. **One fact, one place:** product truth lives in `docs/product/`, execution checklist in
   `docs/planning/`, rationale in `docs/design-notes/` or `docs/studies/`. Link instead of
   repeating.
2. **Rewrite in place:** when direction changes, edit the section directly — no "Update:" blocks.
3. **No code or commits during planning** unless the user explicitly asks to switch to execution.

## Gate

- [ ] Built from `./templates/`; HTML comments and `<placeholders>` removed
- [ ] Every `AF-##` task has scope, goal, dependencies (in valid order), and verifiable acceptance criteria
- [ ] Product decisions updated in `docs/product/` with zero duplication in `docs/planning/`
- [ ] Any technical comparison lists only viable options with ✅ recommendation
- [ ] All `UNVERIFIED` items listed explicitly
