# Product & Domain Specification — Poente

Self-contained product blueprint for **Poente** (personal travel planner with an embedded AI
assistant). Architectural and code rules live in each module's `docs/guidelines/`; phased execution
and task tracking live in the external workspace tracker (see
[.agents/task-tracker.example.md](../../.agents/task-tracker.example.md)).

## Documents

| Document | Covers |
|---|---|
| [domain-model.md](./domain-model.md) | Trip, Activity, itinerary rules (multi-day banners, untimed items, conflict detection), and Phase 3 rich planning (travelers, FX-converted costs, decision slots/options/conditions, item status) |
| [user-flows.md](./user-flows.md) | Core user journeys in pt-BR: Google Sign-In, trip dashboard & settings, day-grouped itinerary, multi-step activity creation, embedded AI chat drawer/sheet, Phase 3 planning views, and installable PWA |
| [google-places.md](./google-places.md) | Server-side Google Places API v1 integration in `api/` (`places/`): phased operations, place subtype taxonomy, field masks, session tokens, and free-tier guardrails |
| [ai-assistant.md](./ai-assistant.md) | Conversational trip assistant: pt-BR SSE streaming, `AiProvider` port, sliding-window context, persisted single-active conversation per trip, and batch confirmation cards |
