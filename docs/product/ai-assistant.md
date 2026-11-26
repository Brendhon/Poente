# AI Assistant — Product & Architecture Specification

An embedded conversational travel assistant inside **Poente** that helps plan a trip in natural
language (`pt-BR`) like a real travel agent.

## Capabilities by phase

### Phase 2 (Core conversational assistant)
- Answer questions and recommend itineraries grounded in the user's live trip metadata and
  day-by-day activities.
- Search and suggest real places (text search and nearby search anchored to existing trip places)
  through the `places/` bounded context.
- Guide decision ordering (e.g., pick key tours/activities first, then choose a well-located hotel)
  and assemble day-by-day itineraries.
- Act on trip data through **tool calling**: automatic read tools plus structured single or batch
  write proposals (create/edit/delete activities) gated by explicit user confirmation.

### Phase 3 (Rich-planning intelligence)
- Tailor recommendations to trip traveler profiles (age groups, pace, mobility, preferences).
- Compare `DecisionSlot` alternatives (`agency` vs. `direct`) with FX-converted total and
  per-person costs.
- Explain inclusions, fare rules, baggage allowances, cancellation windows, refundability, and
  rescheduling conditions.
- Propose updates to options/costs and generate concise pt-BR summaries ready to share with fellow
  travelers.

## Non-negotiable product & security rules

1. **Confirmation before writes (batch-capable & idempotent):** read tools run automatically; any
   tool call that creates, updates, or deletes trip data must return a structured proposal (single
   action or multi-item batch, such as building a full day) and wait for explicit user confirmation.
   Users can confirm individual items, click "Confirmar todas", or reject ("Recusar"). Proposal
   item states (`pending`, `confirmed`, `rejected`) are persisted on the assistant message in
   PostgreSQL so page reloads never lose state or re-execute mutations.
2. **Streaming in pt-BR:** chat responses stream incrementally to `web/` (SSE) in Brazilian
   Portuguese.
3. **Server-side only:** model calls live strictly in `api/` — API keys never reach `web/`.
4. **Provider-agnostic port:** `assistant/application/port/AiProvider` isolates the model behind
   an outbound interface; the initial adapter in `assistant/infrastructure/` targets the configured
   **Google Gemini API (`GEMINI_MODEL`, free tier)** so models or providers can be swapped without
   touching domain or use cases.
5. **Free-tier context discipline:** build model prompts with a sliding window (structured live
   trip snapshot + most recent conversation messages) rather than unbounded message histories.
6. **User isolation on every tool:** every assistant tool delegates to the owning bounded context's
   use cases with the authenticated `AuthPrincipal`, obeying the exact same ownership DoD as REST
   endpoints.
7. **Persisted conversation history:** conversations and messages are stored per trip in
   PostgreSQL (owned by the `assistant/` context). Each trip exposes one active conversation with
   an explicit "Nova conversa" action that archives the previous thread while keeping
   `conversation_id` records intact.

## Module placement

- **`api/` (`assistant/` bounded context):**
  - `domain/`: conversation, message, batch proposal/item confirmation state models (pure Java, no
    Spring/JPA/SDK).
  - `application/`: chat orchestration use cases, sliding-window context builder, tool registry,
    outbound `AiProvider` port.
  - `infrastructure/`: Gemini streaming adapter, JPA persistence for conversations/messages/proposals,
    SSE streaming and proposal-confirmation REST controllers.
- **`web/` (`features/assistant/`):** collapsible desktop side panel (split-pane/drawer) and
  dedicated mobile tab/sheet (`390x844`), SSE streaming consumer over `shared/api`, "Nova conversa"
  action, and interactive batch confirmation cards (see [user-flows.md](./user-flows.md)).
- **`deploy/`:** `GEMINI_API_KEY` configured exclusively in `deploy/apps/api/.env` (required in
  `prod`, no default).
- **Contract discipline:** streaming chat and confirmation endpoints follow the `contract-first`
  skill before implementation.
