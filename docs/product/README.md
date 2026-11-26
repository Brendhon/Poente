# Product & Domain Specification — Afora

Self-contained product blueprint for **Afora** (personal travel planner with an embedded AI
assistant). Architectural and code rules live in each module's `docs/guidelines/`.

## Documents

| Document | Covers |
|---|---|
| [domain-model.md](./domain-model.md) | Trip, Activity, 5 activity categories, place taxonomy, itinerary rules, and planned AI-oriented extensions (travelers, costs, options, conditions, item status) |
| [ai-assistant.md](./ai-assistant.md) | Conversational trip assistant: pt-BR streaming, Gemini free tier behind an outbound port, tool calling with user confirmation, and PostgreSQL chat history |
| [user-flows.md](./user-flows.md) | Core user journeys: Google Sign-In, trip dashboard & filters, trip/activity forms, day-grouped itinerary, embedded chat, and PWA |
| [google-places.md](./google-places.md) | Server-side Google Places API v1 integration in `api/` (`places/` bounded context): autocomplete, details, text search, nearby search, field masks |
