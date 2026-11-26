---
name: ship-task
description: >-
  Deliver a Poente backlog task (AF-##) or feature end to end: read task from Notion MCP ->
  contract-first -> written plan with approval gate -> implement -> self-check -> independent
  subagent code review -> browser check -> validation gate -> hand back. Use whenever the user asks
  to ship, deliver, or implement a task from the Notion task tracker or any multi-step feature.
---

# Poente — End-to-End Task Delivery (`ship-task`)

Follow these steps strictly in order. Always communicate with the user (including plans and
summaries) in **pt-BR**.

## 1. Read the task

- If given a task code (`AF-##` or `ICE-##`), read `.agents/task-tracker.local.md` (see
  `.agents/task-tracker.example.md` for the expected schema) to obtain the Notion `Data Source URL`.
  Query the matching task via Notion MCP (`notion-query-data-sources` + `notion-fetch`) and
  extract: **Escopo**, **Descrição**, **Depende de** relations, **UNVERIFIED** callouts, and
  **Critérios de aceite**.
- If any prerequisite in **Depende de** does not have `Status = Concluído`, flag it to the user
  before planning.
- If `.agents/task-tracker.local.md` does not exist or given a free-form request instead of a task
  code, state the inferred acceptance criteria explicitly in the plan.

## 2. Contract first

- Whenever the task crosses `api/` <-> `web/`, changes an endpoint, or diagnoses a bug, apply the
  **`contract-first`** skill before planning.
- Prove routes, DTOs, error codes, and auth guards from source (`file:line`). Label anything
  unconfirmed as `UNVERIFIED` and raise it as a question in the plan.

## 3. Plan, then stop for approval

- Write a detailed **implementation plan artifact** (`implementation_plan.md` in **pt-BR**, with
  `RequestFeedback: true` and `UserFacing: true`) covering:
  - files to create/modify per module (`api/`, `web/`, `deploy/`, `docs/`);
  - API contract changes and Flyway migrations (if any);
  - test scenarios mapped 1-to-1 to the task's acceptance criteria;
  - verification steps (gate + browser check when UI changes).
- Apply the **simplicity budget** (`AGENTS.md`): propose the simplest design that meets the
  requirement; justify any added abstraction in two sentences before writing it.
- **Stop and wait for explicit user approval.** Do not edit repository files before approval.

## 4. Implement

- If this is a tracked Notion task, update its `Status` property to `Em andamento` via
  `notion-update-page` (`command: "update_properties"`) before starting implementation.
- Implement strictly what the approved plan specifies. No dead aliases or legacy shims — rename or
  replace in place.
- Follow module guidelines (`api/docs/guidelines/*`, `web/docs/guidelines/*`,
  `deploy/docs/guidelines/*`). For UI work, read `web/docs/design-system/MASTER.md` (and any
  matching `web/docs/design-system/pages/<page>.md` override), reuse `web/src/shared/ui/`
  primitives before adding custom markup, and consult `ui-ux-pro-max`, `branding.md`, and
  `ui-patterns.md`.

## 5. Self-check before review

Inspect your diff against common Poente pitfalls and mark each checked, fixed, or N/A:

- **Ownership isolation (`api/`):** user-owned queries/mutations derive owner strictly from
  `AuthPrincipal`, return `404` on foreign IDs, and ship an ownership-isolation test.
- **Persistence (`api/`):** schema changes use a new `V<n+1>` Flyway migration (never edit a
  released migration); no nullable timestamp `(:p is null or col >= :p)` trap on PostgreSQL.
- **Security & secrets:** no secret in `web/`; no default secret in `application-prod.yml`; no
  token/key logged.
- **Dates & time:** timezone handling clear; `endDate >= startDate` and same-day
  `endTime > startTime` validated.
- **Frontend UI & forms (`web/`):** all 4 list states handled (loading skeleton, error + retry,
  empty workspace, no filter matches); `isDirty` read in render when using `useBlocker`; zero
  horizontal overflow on mobile; no raw `localStorage` or `fetch`/`axios` outside `shared/`.
- **AI-first docs & comments:** no stale state, dates, counts, or code narration.

## 6. Independent code review (`code-review` skill)

- Load and execute the **`code-review`** skill (which delegates a fresh read-only review to a
  `research` subagent over `git diff` + untracked files, checking correctness, security/ownership,
  architecture boundaries, and acceptance criteria).
- Fix every **Crítico** and **Importante** finding before proceeding. State clearly if any
  suggestion is intentionally deferred and why.

## 7. Browser check (when UI changed)

- Run the **`browser-check`** skill via Chrome DevTools MCP: navigate by clicking from `/`,
  verify functional acceptance criteria, console errors, performance trace, desktop/mobile
  Lighthouse accessibility, and `390x844` responsiveness.
- **Never run concurrently with the validation gate (step 8).**
- Report any unverified scenario with the exact reason.

## 8. Validation gate

- Run the **`gate`** skill for **every touched module**:
  - `web/`: `pnpm gate` (`type-check`, `lint`, `format:check`, `test`, `build`);
  - `api/`: native JDK 25 `.\mvnw.cmd -ntp spotless:apply verify` (or `clean verify` after
    migration changes) against `postgres-test`, confirming zero `Couldn't import class` warnings;
  - `deploy/`: `docker compose config -q` + `shellcheck -x`.
- Paste real command output and literal test counts. Never declare done on a partial gate.

## 9. Hand back

- If this was a tracked Notion task and **all** acceptance criteria and gates passed, update the task
  page in Notion via `notion-update-page`: check off the verified `- [x]` acceptance criteria in the
  page body (`update_content`) and set `Status` to `Concluído` (`update_properties`).
- **Do not commit, branch, push, or revert unless explicitly asked.**
- Summarize in **pt-BR**:
  - acceptance criteria checklist (passed / unverified);
  - any API contract changes (flagged explicitly);
  - list of new untracked files;
  - suggestion to run the `commit` skill when ready.
