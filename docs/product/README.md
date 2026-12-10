# Product & Domain Specification — Poente

Self-contained product blueprint for **Poente** (personal travel planner with an embedded AI
assistant). Architectural and code rules live in each module's `docs/guidelines/`; phased execution
and task tracking live in the external workspace tracker (see
[.agents/task-tracker.example.md](../../.agents/task-tracker.example.md)).

## Documents

| Document | Covers |
|---|---|
| [domain-model.md](./domain-model.md) | Trip, Activity, itinerary rules, Phase 2 personalization profiles (`UserProfile`, `TripProfile`), and Phase 3 rich planning (individual travelers, trip budget, item status) |
| [user-flows.md](./user-flows.md) | Core user journeys: Google Sign-In, first-access user profile onboarding, trip dashboard & settings, day-grouped itinerary, multi-step activity creation, spacious AI assistant workspace, Phase 3 planning views, and installable PWA |
| [google-places.md](./google-places.md) | Server-side Google Places API v1 integration in `api/` (`places/`): phased operations, place subtype taxonomy, field masks, session tokens, and free-tier guardrails |
| [ai-assistant.md](./ai-assistant.md) | Conversational travel specialist: SSE streaming in the traveler's language, `AiProvider` port, structured blocks (`question`, `options`, `proposal`), trip-less to trip-linked threads, token compaction, and persisted confirmation cards |
| [localization.md](./localization.md) | Supported languages (`pt-BR`, `en`), language resolution and persistence, Atlas and Google Places language behavior, editorial glossary, and English voice |
