---
name: contract-first
description: >-
  Verify every cross-boundary contract (api/ <-> web/) from source with file:line evidence before
  proposing a plan or writing code, and prove bug root causes with evidence before fixing. Use
  whenever a change spans frontend and backend, consumes or changes an API endpoint, or diagnoses
  a bug whose failure layer is not yet proven.
---

# Poente — Contract-First Verification

The most expensive failure mode in a monorepo is planning or implementing against an **assumed**
API shape or an **assumed** root cause. Verify both sides from source before writing code.

## When this applies

- A change spans `api/` and `web/`.
- `web/` consumes a new or updated endpoint from `api/`.
- A bug's failing layer is not yet proven by evidence.
- A doc or note describes behavior you have not confirmed in source.

## Source of truth order

1. **`api/` source code** (controllers, DTOs/records, validation annotations, security config,
   `@RestControllerAdvice` handlers) is canonical for endpoint contracts.
2. **`web/` source code** (`features/*/api/`, `shared/api/`) is secondary evidence — often where
   drift lives.
3. **Docs, OpenAPI summaries, and design notes** are reference only — never treat them as a
   verified contract without checking source.

For broad read-only contract sweeps across many files, if your client supports subagents, you may
delegate source collection to a fast, read-only subagent, keep only its verified `file:line` table
and consumer list, and clean it up as soon as it reports back (if required by your client).

## 1. Contract table (required before planning)

Produce one row per cross-boundary call before proposing an implementation:

| # | Route | Method | Request shape | Response shape | Atomicity | Error / partial-success semantics | Auth | Source (`file:line`) | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `/api/...` | POST | ... | ... | atomic / per-item | ... | Bearer / public | `api/...:120` | verified |
| 2 | `/api/...` | GET | ... | ... | — | — | — | — | **UNVERIFIED** |

Rules:

- Every verified cell comes from reading the source, never inferred from method names or wrappers.
- List current `web/` consumers (`file:line` + role: `api`, `hook`, `page`), or state explicitly
  that none exist yet.
- Anything not confirmed in source is marked **`UNVERIFIED`** and turned into an explicit question.
- Confirm the table with the user before implementing when any row is `UNVERIFIED` or when an
  existing contract is changing.

## 2. Traps to verify explicitly

- **Exact path segment**: read `@RequestMapping` / `@GetMapping` / `@PostMapping` verbatim.
- **Atomicity**: full rollback vs. per-item partial success changes UI error handling completely.
- **Nullable timestamp filters**: `(:param is null or col >= :param)` fails on PostgreSQL even
  when it looks valid in JPQL — flag any nullable timestamp query filter.
- **Error shape**: confirm the exact `ApiErrorResponse` `code` and HTTP status; frontend branches
  on `code` and status, never on `message`.
- **Ownership & auth**: confirm whether the endpoint is public (`PublicPaths`) or authenticated,
  and whether resource ownership by authenticated user is enforced.

## 3. Diagnosing a bug

Prove the failure point with evidence before proposing a fix:

1. Is a network request actually issued? (If not, the failure is client-side — routing, params,
   state, or guards.)
2. What is the actual HTTP status code and response body?
3. Which layer first produces or receives wrong data?

State the proven failure point first. If evidence is missing, say what you need rather than
presenting a hypothesis as a diagnosis.

## Gate

- [ ] Contract table complete; every row verified with `file:line` or marked `UNVERIFIED`
- [ ] Atomicity, error semantics, and auth stated for every write endpoint
- [ ] All `web/` consumers listed
- [ ] Every API contract change flagged explicitly

## MUST NOT

- Infer a contract from a doc, OpenAPI summary, or frontend wrapper alone.
- Present an unproven hypothesis as a root cause.
- Implement while required rows are `UNVERIFIED` without explicit user go-ahead.
- Send query/body parameters that the backend ignores silently.
