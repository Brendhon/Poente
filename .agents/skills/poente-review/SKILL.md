---
name: poente-review
description: >-
  Perform an independent, read-only code and security review of Poente's working tree (git diff +
  untracked files) against module guidelines, ownership isolation, PostgreSQL/Flyway traps,
  frontend layer boundaries, acceptance criteria, and the maintainability of touched code, running
  the client's native code review first when one exists (or a read-only Claude worker inside
  Orca). Use when asked to review changes, invoke the poente-review skill, or
  during ship-task.
---

# Poente — Code & Security Review (`poente-review`)

Review the current changes objectively without editing any files. Present findings in **pt-BR**.

## 1. Scope the diff

Inspect only the real change set in Poente:

- `git status --short --untracked-files=all`
- `git diff` (unstaged) and `git diff --cached` (staged)
- Read every new untracked source/config/migration file in full (skip lockfiles and generated
  output).

If the user passes a specific commit range or module (`api/`, `web/`, `deploy/`), restrict the
review to that target.

## 2. Independent review pass

Run two layers. The first finds generic correctness bugs; the second applies Poente's invariants,
which no generic reviewer knows.

1. **Correctness pass.**
   - **Native review available** (e.g. Claude Code's `code-review` skill): run it on the same
     scope at `medium` effort unless the user names another level, and never at `max`/`ultra`
     unless the user explicitly asks — those are the costliest levels. Keep it read-only: no
     `--fix`, no `--comment`; fixes happen after the report, in the main session.
   - **No native review, running inside Orca:** delegate the whole review to a Claude worker so it
     runs Claude Code's native review with fresh eyes. Orca counts as available only when
     `ORCA_CLI_COMMAND` is set and `"$ORCA_CLI_COMMAND" status --json` succeeds; otherwise skip
     to the next bullet.
     1. Record `git status --short --untracked-files=all` and `git diff HEAD | sha256sum`.
     2. Write a spec file (outside the repository) that tells the worker to run this skill on the
        same scope, edit nothing, never pass `--fix` or `--comment`, and put the complete pt-BR
        report from section 3 in the `worker_done` body.
     3. Load the `orchestration` skill and start one worker:
        `"$ORCA_CLI_COMMAND" orchestration worker-start --environment local --worktree current
        --agent claude --spec-file <spec>`. Never pass `--keep-open`: a finished worker closes
        with its terminal. End your turn; Orca wakes you with the report.
     4. Repeat step 1. If the status or hash differs, tell the user which files the reviewer
        changed before anything else, since the worker shares this working tree and Orca does
        not enforce read-only.
     5. Treat the report as native findings and continue with the merge below. If the worker
        fails to start or ends without a report, fall back to the next bullet and say so.
   - **No native review, outside Orca:** when reviewing changes written in the same session and
     your client supports read-only subagents, delegate the review with the diff/file list and
     the checklist below so the reviewer has fresh eyes and cannot alter files (clean up the
     subagent once it returns its final report if your client requires explicit termination).
     Otherwise perform a strict read-only self-review pass against the same diff and checklist.
2. **Poente checklist — always.** Even after a native review, check every touched area against the
   invariants below.
3. **Merge.** Fold the native findings into the report in section 3: keep only findings you
   verified against source, re-rank them with Poente's severities, and list a defect both layers
   found once.

Check every touched area against Poente's invariants:

### Correctness & edge cases
- Logic bugs, null/empty handling, off-by-one pagination, race conditions, or unhandled promise
  rejections.
- Date/time validation (`endDate >= startDate`, same-day `endTime > startTime`, timezone clarity).
- Every acceptance criterion (from `AF-##` or the user's request) is actually satisfied and tested.

### Security & ownership (`api/`, `web/`, `deploy/`)
- **Ownership isolation:** every user-owned read/write/delete derives `owner_user_id` strictly
  from `AuthPrincipal` (never from request payloads), rejects foreign IDs cleanly (`404`), and
  ships an ownership-isolation test.
- **Auth & secrets:** no secret in `web/`; no default secret in `application-prod.yml`; no token,
  password, or API key logged; `PublicPaths` remains the single source of truth.
- **AI assistant safety:** write tool calls always require explicit user confirmation before
  persisting; every tool enforces authenticated user ownership.
- **Deploy hygiene:** `x-logging` on every service, `expose:` instead of `ports:`, PostgreSQL on
  internal network only, no committed `.env` or certs.

### Architecture & module traps
- **`api/`:** pure `domain/`, `infrastructure -> application -> domain`, no edited released
  Flyway migration, no `(:param is null or col >= :param)` nullable timestamp trap on PostgreSQL,
  errors mapped through `ApiErrorResponse` with stable `code`, API contract changes flagged.
- **`web/`:** `app | layouts -> features | pages -> shared`, React-free `model/`, single
  `shared/api` client, errors classified by `code` (never parsing `message`), typed
  `shared/storage` wrappers, `isDirty` read during render when using `useBlocker`, all 4 list
  states (loading, error, empty, no filter matches), zero mobile horizontal overflow.
- **UI copy:** inspect added or changed JSX text, attributes (`aria-label`, `alt`, `title`,
  `placeholder`), document titles, validation messages, toasts, and status/error copy. Trace strings
  built in helpers or passed through props to their render sites. Flag visible literals that bypass
  the catalogs and keys without both locales in the same PR. Preserve proper names and traveler
  content. The catalog parity test cannot detect copy outside the catalogs.
  [Web catalog rules](../../../web/docs/guidelines/architecture.md#ui-copy-and-languages)
- **Simplicity & AI-first docs:** no unjustified abstraction (< 3 call sites), no stale state or
  narrated comments. Extracting a cohesive rule into its own class or method is justified below
  three call sites when it makes that rule testable without Spring, HTTP, or the database; the
  change states that reason in two sentences.

### Maintainability (touched code only)
Judge only code the diff touches, never the rest of the repository. Report what these signals
find; do not refactor during the review.
- A method that mixes several responsibilities, or nests loops and `switch` deeply enough that one
  flow cannot be read at once.
- Text sent to a model (prompts, corrections, instructions) written inline in code instead of the
  module's prompt resources.
- The same stub, fixture, or hand-escaped JSON repeated three or more times in tests, where a
  helper or builder would remove it.
- A test file that mixes unrelated areas, or test data (scenarios, tables of cases) written as
  code.
- A cohesive rule buried in a larger flow, reachable only through an integration test.

Severity: **Importante** when the touched code is harder to change safely than before the diff;
otherwise **Sugestão**. Each finding names the split or helper that fixes it. An approved
refactor is its own task, outside the reviewed change: it must keep behavior, and when it touches
anything sent to a model (prompts, schemas, tool results) it proves those bytes unchanged and
re-runs the live evaluation. A client's native simplification tool (e.g. Claude Code's
`simplify` skill) edits files, so it never runs during the review; use it afterwards, in the main
session, once the refactor is approved.

## 3. Report format (in pt-BR)

Skip formatting/style nits already enforced by Prettier, ESLint, or Spotless. Group findings by
severity:

- **Crítico** *(bloqueia entrega — bug real, falha de segurança/ownership, perda de dados ou
  quebra de contrato)*
- **Importante** *(corrigir antes do gate — violação de fronteira, edge case sem teste, armadilha
  de banco/React)*
- **Sugestão** *(opcional — simplificação clara sem mudar comportamento)*

Each finding includes: `file:line`, what is wrong and **why**, and the concrete fix.

Finish with:
- **Testes / cobertura faltante** (if any);
- **Veredito:** `Aprovado`, `Aprovado com ressalvas`, or `Ajustes necessários`.

## MUST NOT

- Edit, create, or delete repository files during the review.
- Invent issues without citing `file:line` evidence read from source.
- Flag formatting preferences owned by Prettier or Spotless.
