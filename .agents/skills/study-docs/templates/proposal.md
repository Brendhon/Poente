<!-- Copy to docs/studies/<topic>/proposal.md and strip HTML comments. -->
# Design Proposal — <Topic Title>

Defines **what holds** for implementation. Alternatives and trade-off analysis live in
[study.md](./study.md).

## 1. Decisions

| Code | Decision | Study ref |
|---|---|---|
| `D01` | `<concise decision statement>` | [study.md §2](./study.md) |

## 2. Target design & contracts

### Data model (`api/`)
- Tables, ownership rules, and Flyway migration notes.

### API surface (`api/` <-> `web/`)
| Method | Route | Request | Response | Auth |
|---|---|---|---|---|
| `GET` | `/api/...` | — | `...` | Bearer |

### Frontend impact (`web/`)
- Features, routes, state, and error handling impact.

### Deployment impact (`deploy/`)
- Environment variables, resource limits, or compose changes (or "None").

## 3. Delivery phases

1. **Phase 1:** `<vertical slice or foundation>`
2. **Phase 2:** `<follow-up increment>`

## 4. Open items

| Item | Impact |
|---|---|
| `<open question>` | `<what depends on it>` |
