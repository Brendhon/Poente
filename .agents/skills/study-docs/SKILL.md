---
name: study-docs
description: >-
  Lightweight product planning, Notion MCP task tracker/backlog management, and focused
  technical studies (docs/studies/<topic>/study.md) for Poente. Use when planning product scope,
  MVP phases, user flows, breaking work into AF-## tasks with acceptance criteria in Notion, or
  comparing concrete technical alternatives before implementing.
---

# Poente — Lean Product Planning & Technical Studies

Keep planning clear, concise, and free of corporate ceremony. Always discuss with the user in
**pt-BR**; write repository files under `docs/**` in **English** (per root `AGENTS.md`), and write
Notion task cards in the language specified by `.agents/task-tracker.local.md`.

Technical study templates live in `./templates/`. Copy `./templates/study.md` and strip HTML
comments before finishing.

## Two lean modes

### Mode 1: Product Planning & Notion Backlog

Use when defining product scope, MVP cuts, journeys, or breaking features into an executable
backlog in the external task tracker.

1. **Ground in source:** read `AGENTS.md`, `docs/product/*`, `.agents/task-tracker.local.md` (or
   `.agents/task-tracker.example.md` if absent), and inspect `api/` and `web/` so nothing
   contradicts the existing scaffold.
2. **Interview first (in pt-BR):** ask focused, short batches of questions to lock down:
   - MVP cut vs. later phases;
   - core screens, user flows, and edge cases;
   - data/contract decisions that unblock the next phase.
   Only surface technical trade-offs that actually matter (2–3 viable options with a clear ✅
   recommendation).
3. **Write lean outputs (only after user alignment):**
   - **Update `docs/product/*` in place** with finalized product decisions (rewrite affected
     sections; never append changelog notes).
   - **If the Notion MCP is connected, create/update tasks** in the data source configured in
     `.agents/task-tracker.local.md` (e.g. via `notion-query-data-sources`, `notion-create-pages`,
     `notion-update-page`):
     - Use numbered codes (`AF-##` for planned phases, `ICE-##` for `Icebox`), `Ordem`, `Fase`,
       `Escopo` (`api`, `web`, `deploy`), `Tipo`, 1–2 line `Descrição`, `Depende de` relations,
       and `## Critérios de aceite` checkboxes inside the page body (plus a `<callout>` for any
       `UNVERIFIED` decision).
     - When the task lets the traveler read or change planning data, include its Atlas criteria
       in the same card (read, proposal through the same use case, live scenarios), or state why
       Atlas stays out, per the "Atlas parity" rule in `docs/product/ai-assistant.md`.
     If the Notion MCP is unavailable in the current session, output the structured task list in
     chat so the user can sync it manually.
4. **Stable IDs:** once an `AF-##` or `ICE-##` code exists, never renumber it; append new tasks at
   the end.

### Mode 2: Focused Technical Study (`docs/studies/<topic>/study.md`)

Use **only** when a specific technical decision has genuine trade-offs worth recording before
coding. One single file — no multi-document sprawl.

- Built from `./templates/study.md`:
  - **Context & restrictions** (what is infeasible and why — impossible options stay out of tables);
  - **Viable alternatives** (`Option | Pros | Cons` with ✅ on the recommended option);
  - **Decision (`D01`, `D02`...)** + target contracts/impacts + reopening trigger;
  - **Risks / `UNVERIFIED` items** and verified `file:line` evidence.

## Editorial rules

1. **One fact, one place:** product truth lives in `docs/product/`, execution backlog in Notion
   (configured via `.agents/task-tracker.local.md`), rationale in `docs/design-notes/` or
   `docs/studies/`. Link instead of repeating.
2. **Rewrite in place:** when direction changes, edit the section directly — no "Update:" blocks.
3. **No code or commits during planning** unless the user explicitly asks to switch to execution.

## Gate

- [ ] Notion task entries have `Código`, `Fase`, `Escopo`, `Tipo`, `Ordem`, `Descrição`, `Depende de`, and verifiable `## Critérios de aceite` checkboxes
- [ ] Tasks touching traveler planning data carry Atlas parity criteria or say why Atlas stays out
- [ ] Product decisions updated in `docs/product/` with zero duplication in Notion task bodies
- [ ] Any technical study built from `./templates/study.md` with HTML comments removed and only viable options listed with ✅ recommendation
- [ ] All `UNVERIFIED` items listed explicitly in the study or Notion task callout
