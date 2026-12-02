---
name: ship-task
description: >-
  Deliver a Poente backlog task (AF-##, ICE-##) or multi-step feature end to end: read Notion task ->
  ground in source, guidelines, and contracts -> resolve open decisions via targeted interview ->
  written plan with approval gate -> implement -> code review -> browser check -> validation gate ->
  hand back. Use whenever the user asks to ship, deliver, or implement a backlog task or multi-step
  feature.
---

# Poente — End-to-End Task Delivery (`ship-task`)

Execute these steps strictly in order. Communicate with the user (questions, plans, reports) in
**pt-BR**; keep code, identifiers, comments, and `.agents/**` / `docs/**` files in **English** per
[../../../AGENTS.md](../../../AGENTS.md). If your client supports subagents and requires explicit cleanup,
terminate finished subagents as soon as they report back.

## 1. Read the task & check prerequisites

- **Tracked task (`AF-##` / `ICE-##`):** read `.agents/task-tracker.local.md` (schema in
  [../../task-tracker.example.md](../../task-tracker.example.md)) for the Notion `Data Source URL`.
  If the Notion MCP is connected, query the task (e.g. via `notion-query-data-sources` +
  `notion-fetch`) and extract `Escopo`, `Descrição`, `Depende de`, `UNVERIFIED` callouts, and
  `Critérios de aceite`. Flag any `Depende de` prerequisite whose `Status` is not `Concluído`
  before planning. If the Notion MCP is unavailable in the current session, ask the user to paste
  the task details or acceptance criteria in chat and proceed.
- **Free-form request (or absent `.agents/task-tracker.local.md`):** extract explicit goals and note
  missing acceptance criteria or edge cases to lock down in Step 3. If the request is still an
  unshaped product or epic exploration rather than a deliverable feature, stop and recommend
  a structured requirements interview or [../study-docs/SKILL.md](../study-docs/SKILL.md) first.

## 2. Ground in source, guidelines, and contracts

Read these **before** asking questions or drafting a plan so nothing contradicts existing code or
rules:

- Touched module `AGENTS.md` and `docs/guidelines/*` (`api/`, `web/`), plus
  `docs/deploy.md` and `docs/product/*` when deploy, domain, or user-flow rules apply.
- For `web/` UI changes: `web/docs/design-system/MASTER.md`, any matching
  `web/docs/design-system/pages/<page>.md` override, and reusable primitives in
  `web/src/shared/ui/`.
- When the task lets the traveler read or change planning data, plan its Atlas support too (the
  "Atlas parity" rule in `docs/product/ai-assistant.md`). If the Notion card lacks Atlas
  criteria, raise it in Step 3 instead of shipping the feature without them.
- Whenever the task crosses `api/` <-> `web/`, alters an endpoint, or diagnoses an unproven bug:
  execute [../contract-first/SKILL.md](../contract-first/SKILL.md) to verify routes, DTOs, error
  `code`s, atomicity, and auth guards with `file:line` evidence.

## 3. Grill open decisions (conditional, before planning)

- **Never ask what source code, guidelines, or the Notion card already answer.**
- **Skip directly to Step 4** when acceptance criteria, UX states, and contracts have zero
  `UNVERIFIED` items or genuine trade-offs — never invent filler questions.
- **Interview the user (using your client's structured question tool if available, or directly in chat)**
  (in **pt-BR**, batching independent questions when possible, putting `(Recommended)` first with
  concise trade-off context) whenever any of these exist:
  - `UNVERIFIED` callouts in Notion or `UNVERIFIED` rows / contract changes from `contract-first`;
  - free-form requests missing concrete acceptance criteria, validation rules, or edge cases;
  - multiple viable UX flows, partial-failure semantics, or design trade-offs not settled by docs.
- Wait for the user's answers before writing the plan so the implementation plan reflects locked
  decisions rather than assumptions.

## 4. Write the plan & wait for approval

- Present the implementation plan in **pt-BR** (using your client's plan/artifact mechanism if
  available, or directly in chat) covering:
  - locked acceptance criteria (from Notion or confirmed in Step 3) mapped 1-to-1 to test scenarios;
  - files to create or modify per module (`api/`, `web/`, `docs/`);
  - verified API contract changes and new Flyway migrations (flagged explicitly);
  - verification targets (`browser-check` screens and module `gate` runs).
- Enforce the simplicity budget ([../../../AGENTS.md](../../../AGENTS.md)): propose the simplest
  design that satisfies the criteria; justify any extra abstraction in two sentences before
  including it.
- **Stop and wait for explicit user approval.** Do not edit repository files or Notion task status
  before approval.

## 5. Implement

- If delivering a tracked Notion task and the Notion MCP is connected, set `Status` to
  `Em andamento` (e.g. via `notion-update-page` with `command: "update_properties"`).
- Implement strictly what the approved plan specifies — rename or replace in place with zero dead
  aliases or legacy shims.
- For `web/` UI work, apply [../ui-ux-pro-max/SKILL.md](../ui-ux-pro-max/SKILL.md) alongside
  `web/docs/guidelines/branding.md` and `web/docs/guidelines/ui-patterns.md`.

## 6. Self-check & independent code review

- Load [../poente-review/SKILL.md](../poente-review/SKILL.md). Self-inspect your diff against its
  checklist first so obvious defects, missing list states, or ownership gaps are fixed before
  delegating, then run the independent read-only review pass defined in
  [../poente-review/SKILL.md](../poente-review/SKILL.md) (its native review when your client has
  one, otherwise a read-only subagent or self-review, plus its Poente checklist either way).
- Fix every **Crítico** and **Importante** finding before advancing; state explicitly if any
  **Sugestão** is deferred and why.

## 7. Browser check & validation gate (sequential)

- **Browser check (when `web/` UI changed):** execute [../browser-check/SKILL.md](../browser-check/SKILL.md)
  first and resolve any functional, console, performance, accessibility, or mobile layout findings.
- **Validation gate (always, after `browser-check` finishes):** execute
  [../gate/SKILL.md](../gate/SKILL.md) for every touched module (`web/`, `api/`, Docker). Never
  run `browser-check` and `gate` concurrently. If gate or review fixes alter code/UI, re-run the
  affected checks before finishing.

## 8. Hand back

- If this was a tracked Notion task and **every** acceptance criterion and required gate passed,
  update the Notion page when the Notion MCP is connected (check off verified `- [x]` acceptance
  criteria and set `Status` to `Concluído`, e.g. via `notion-update-page`); if the Notion MCP is
  unavailable, note in the summary that the Notion card should be updated manually.
- **Leave git state untouched** — do not commit, branch, push, or revert unless explicitly asked.
- Summarize in **pt-BR**:
  - acceptance criteria checklist (passed / unverified);
  - API contract changes (flagged explicitly);
  - `browser-check` and `gate` tables with real output and literal test counts;
  - new untracked files;
  - reminder that [../commit/SKILL.md](../commit/SKILL.md) is ready when the user wants to commit.
