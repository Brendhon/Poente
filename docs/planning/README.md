# Planning & Roadmap — Poente

Local execution tracker for **Poente**. Product definitions live in
[../product/README.md](../product/README.md); this folder owns phases, task ordering, and
completion status.

## Phases

| Phase | Goal | Tasks | Status |
|---|---|---|---|
| **Phase 1 — MVP** | Usable personal travel planner: UI foundation kit, Google Sign-In, trips, day-grouped itinerary, activities with Google Places (Autocomplete/Details), mobile layout, and installable PWA | `AF-01`–`AF-07`, `AF-16` | Planned |
| **Phase 2 — AI Assistant & Advanced Places** | Google Places Text/Nearby Search and embedded pt-BR Gemini streaming assistant with persisted history and batch write-proposal confirmation cards | `AF-08`–`AF-11` | Planned |
| **Phase 3 — Rich Planning** | Travelers, lifecycle status (`idea..booked`), FX-converted costs, `DecisionSlot`/comparable options/conditions, assistant rich-planning tools, and shareable pt-BR trip summary | `AF-12`–`AF-15` | Planned |

## Backlog

- [backlog.md](./backlog.md) — ordered tasks (`AF-01`–`AF-16`) with scope, dependencies, and
  verifiable acceptance criteria ready for the `ship-task` skill.

## `UNVERIFIED` items to resolve before coding

- **Free external FX rate provider (`AF-13`):** select the concrete free exchange-rate API behind
  `ExchangeRateProvider` (no paid tier required, reliable cacheable rates) via a focused Mode 2
  technical study before starting `AF-13`.
- **Client library choices (`AF-02`, `AF-09`):** confirm Google Identity Services integration
  approach in `web/` (native GIS script vs. wrapper) during `AF-02` planning, and Gemini streaming
  client (official SDK vs. Spring `RestClient` SSE) during `AF-09` planning.

## Working rules

- Pick tasks in dependency order (no task before one listed in `Depends on`).
- Mark `[x]` only after the relevant validation gate passes (`gate` skill) and browser check passes
  for UI changes (`browser-check` skill).
- Never renumber existing `AF-##` IDs; append new tasks at the end.
