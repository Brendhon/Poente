# AI Assistant — Product & Architecture Specification

An embedded conversational travel assistant inside **Afora** that helps plan a trip in natural
language (`pt-BR`) like a real travel agent.

## Capabilities

- Answer questions and recommend itineraries grounded in the user's real trip data and traveler
  profiles.
- Compare quotes and alternatives (e.g. agency package vs. direct booking) with total and
  per-person costs.
- Explain inclusions, fare rules, baggage, cancellation, and rescheduling conditions.
- Guide decision ordering (e.g. pick key tours/activities first, then choose a well-located hotel)
  and assemble day-by-day itineraries.
- Generate concise summaries ready to share with fellow travelers.
- Act on app data through **tool calling** (read trip/itinerary, search places, propose
  create/edit/delete operations on activities, options, and costs).

## Non-negotiable product & security rules

1. **Confirmation before writes:** read tools run automatically; any tool call that creates,
   updates, or deletes trip data must present a structured proposal and wait for explicit user
   confirmation before persisting.
2. **Streaming in pt-BR:** chat responses stream incrementally to `web/` (SSE) in Brazilian
   Portuguese.
3. **Server-side only:** model calls live strictly in `api/` — API keys never reach `web/`.
4. **Provider-agnostic port:** `assistant/application/port/AiProvider` isolates the model behind
   an outbound interface; the initial adapter in `assistant/infrastructure/` targets the **Google
   Gemini API (free tier)** so models or providers can be swapped without touching domain or use
   cases.
5. **User isolation on every tool:** every assistant tool delegates to the owning bounded context's
   use cases with the authenticated `AuthPrincipal`, obeying the exact same ownership DoD as REST
   endpoints.
6. **Persisted conversation history:** conversations and messages are stored per trip in
   PostgreSQL (owned by the `assistant/` context) so planning sessions can be resumed seamlessly.

## Module placement

- **`api/` (`assistant/` bounded context):**
  - `domain/`: conversation, message, proposed action/confirmation models (no Spring/JPA/SDK).
  - `application/`: chat orchestration use cases, tool registry, outbound `AiProvider` port.
  - `infrastructure/`: Gemini HTTP/SDK adapter, JPA persistence for conversations/messages, SSE
    streaming REST controller.
- **`web/` (`features/assistant/`):** embedded trip chat UI, streaming consumer over `shared/api`,
  interactive confirmation cards for proposed write actions.
- **`deploy/`:** `GEMINI_API_KEY` configured exclusively in `deploy/apps/api/.env` (required in
  `prod`, no default).
- **Contract discipline:** streaming chat and confirmation endpoints follow the `contract-first`
  skill before implementation.
