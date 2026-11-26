<!-- Copy to docs/planning/README.md and strip HTML comments. -->
# Planning & Roadmap — Poente

Local execution tracker for **Poente**. Product definitions live in `../product/README.md`;
this folder owns phases, task ordering, and completion status.

## Phases

| Phase | Goal | Tasks | Status |
|---|---|---|---|
| **Phase 1 — MVP** | `<core usable slice>` | `AF-01`–`AF-XX` | Planned |
| **Phase 2** | `<next capability>` | `AF-XX`–`AF-XX` | Planned |

## Backlog

- [backlog.md](./backlog.md) — ordered tasks (`AF-##`) with scope, dependencies, and acceptance
  criteria.

## Working rules

- Pick tasks in dependency order (no task before one listed in `Depends on`).
- Mark `[x]` only after the relevant validation gate passes (`gate` skill).
- Never renumber existing `AF-##` IDs; append new tasks at the end.
