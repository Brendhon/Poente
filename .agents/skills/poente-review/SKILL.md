---
name: poente-review
description: >-
  Perform an independent, read-only code and security review of Poente's working tree (git diff +
  untracked files) against module guidelines, ownership isolation, PostgreSQL/Flyway traps,
  frontend layer boundaries, and acceptance criteria, running the client's native code review
  first when one exists. Use when asked to review changes, invoke the poente-review skill, or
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
   - **No native review:** when reviewing changes written in the same session and your client
     supports read-only subagents, delegate the review with the diff/file list and the checklist
     below so the reviewer has fresh eyes and cannot alter files (clean up the subagent once it
     returns its final report if your client requires explicit termination). Otherwise perform a
     strict read-only self-review pass against the same diff and checklist.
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
- **Simplicity & AI-first docs:** no unjustified abstraction (< 3 call sites), no stale state or
  narrated comments.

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
