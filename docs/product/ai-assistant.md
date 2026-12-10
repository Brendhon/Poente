# Atlas — AI Assistant Product & Architecture Specification

**Atlas** is the embedded conversational travel assistant inside **Poente** that helps plan a trip
in natural language like a real travel agent, replying in the traveler's language
([language rules](./localization.md#atlas)).

## Capabilities by phase

### Phase 2 (Core conversational assistant)
- Act as an interrogative travel specialist that checks the user's `UserProfile` (age/birth date,
  mobility/accessibility, travel interests, preferred pace), `Trip` metadata/`TripProfile` (dates,
  destinations, group composition, budget tier, constraints), and live day-by-day activities before
  responding, asking **only** for missing context.
- Support both **trip-less planning** (starting from the Dashboard before a trip exists and creating
  the trip via confirmation) and **trip-scoped planning** (enhancing an existing trip without
  re-asking known fields such as dates or saved activities).
- Know today's date in the app time zone (`app.time-zone`), sent at the top of the current data. A
  date without a year means its next occurrence, so a new trip is never proposed in the past.
- Draft a new trip with a short description and a `TripProfile` holding everything the traveler
  already said (party size, composition, budget, pace, interests, constraints such as allergies),
  and say what it could not include.
- Search and suggest real places (text search and nearby search anchored to existing trip places)
  through the `places/` bounded context.
- Answer general or time-sensitive destination questions (season, weather, events, tips, opening
  hours) through a `webSearch` read grounded on Google Search, citing the source titles. Places
  that can become activities still come from `places/`, whose IDs are verifiable. Grounding runs as
  its own plain-text call because planning steps use a JSON schema, which grounding tools do not
  combine with reliably.
- Stay on travel and Poente topics: refuse unrelated requests in one sentence and, in mixed
  requests, answer only the travel part.
- Offer a per-conversation usage summary on demand: models grouped by role, token consumption,
  web searches, reply count and average latency, and estimated cost when configured rates are
  available. Never expose raw logs, provider error messages, or planner internals such as intents
  and stages.
- Guide decision ordering (e.g., pick key tours/activities first, then choose a well-located hotel)
  and assemble day-by-day itineraries.
- When asked where activities could fit, consult the itinerary, respect the commitments the
  user wants to keep, and ask only about missing constraints that affect the answer. A suggestion
  can end the exchange. When asked to move activities, preview each item's original and proposed
  date, times, and conflicts. Apply the [day move](./domain-model.md#moving-activities-between-days-phase-2)
  to the explicitly confirmed selection. Swapping two days is one card with a move each way; the
  card keeps times, so time changes are a later request the reply invites after confirmation.
- Emit concise text in the reply language plus **standardized structured response blocks**
  (`question`, `options`, `proposal`) so `web/` renders interactive choices, animated one-by-one
  option cards, and persisted confirmation cards.
- Cover signed-in planning actions available in the product through tools backed by the owning
  use cases. Phase 2 covers trip and activity management, travel profiles, and place search.
  Authentication, session management, and conversation controls belong to the interface.
- For account deletion requests, link to the [account settings flow](./user-flows.md#account-deletion).
  Keep account deletion out of the tool registry.

### Phase 3 (Rich-planning intelligence)
- Extend Phase 2's `UserProfile` and `TripProfile` reasoning with individual traveler profiles (age
  groups, individual pace, mobility, preferences).
- Support saved travelers, trip rosters, and activity participation. Resolve names against the
  relevant roster, ask when a person or activity is ambiguous, and preview the resulting
  participants before confirming a change from all travelers to a specific selection. Apply the
  same [participation rules](./domain-model.md#activity-participation) as the manual flow.
- Read the same [budget totals](./domain-model.md#trip-budget) shown in the trip workspace,
  propose activity creation or edits with costs/statuses through the same use cases as the manual
  flow, and read, create, update, or delete general trip expenses (`TripExpense`) outside the
  timed itinerary.
- Follow the [shareable summary flow](./user-flows.md#shareable-summary).

## Structured response protocol

Alongside concise streaming text in the reply language, assistant turns may attach typed structured
blocks consumed by `web/`:

1. **`question`:** asks one focused clarifying question with clickable options (`single` or `multi`
   select) plus a free-text fallback so the user answers quickly without verbose typing.
2. **`options`:** returns curated alternatives (tours, restaurants, stays, enriched with minimal
   Google Places metadata) for `web/` to present **one option at a time** in an animated card deck
   (select/skip), sending only compact chosen IDs/labels back to the model. Its `mode` is `single`
   when the traveler keeps one place (a stay for the same dates), where picking a card answers at
   once, or `multi` when picks add up (restaurants, tours) and can be sent from any card; blocks
   stored without `mode` read as `multi`. Places from the
   traveler's earlier trips ([reusing a place](./domain-model.md#reusing-a-place-phase-2)) are
   offered the same way. The turn's text comes from the reply model without repeating addresses
   or links. Stay, restaurant, and tour recommendations are
   concrete places, so they arrive as cards even after a `webSearch`. Each card on screen loads its
   Place Details and up to three [photos](./google-places.md) live; the stored block keeps only
   IDs, names, addresses, and the Phase 6 notes below.
   **Phase 6 ([visual discovery](../studies/visual-discovery/study.md)):** each card carries an
   optional `note` (at most 300 characters) from the reply model saying why that place fits,
   shown on the card; the reply text keeps only a short intro and any "not found" warning. Notes
   that fail leave the cards without one and never fail the turn. Later turns show the model each
   card with its note after that intro, as conversation data. Cards are kept (♥, swipe right) or
   discarded (✕, swipe left). Sent picks always lead to one `createActivity` proposal for the
   picked places, or to one `question` when the day or time is missing. A deck with every card
   discarded offers **"Ver outras opções"**, which searches again without the places already shown.
3. **`proposal`:** persists one or more pending write actions with their target, change, and impact
   for explicit confirmation. A confirmed `createTrip` item carries the created `tripId`, live and in
   history, so `web/` can open that trip's workspace. Confirmation records one Atlas-only
   `question` turn at the end of the history in the same transaction, even when a later reply
   followed the card. The turn has an empty traveler message and is excluded from model context.
   If the draft marked `itineraryAgreed`, the question offers to add the agreed activities in
   one `createActivity` card. Otherwise it offers to start planning, using activities already
   agreed in the conversation when available. Activities require their own confirmation.
   "Agora não" ends the offer without calling the model or changing the trip.
   A new `createTrip` proposal marks the
   conversation's still-pending trip drafts `superseded` ("Substituída", with no actions), so only
   the latest draft can be confirmed; `web/` reads the history again to show it without a reload. When the
   message that asked for the change also asks something else, the same reply answers it before
   the review text; if that answer fails, the text says so and the proposal still stands.
4. **`sources`:** attached when the turn's `webSearch` reads cited pages, so `web/` shows them next
   to the text and the traveler can verify time-sensitive facts. It lists up to 5 pages with
   distinct titles as `{title, url}`, with the `url` kept exactly as the provider returns it (a
   grounding redirect that may expire, so the title still identifies the page); only `https`
   links are kept. The live `done` event also carries `searchSuggestions`, the provider's Search
   Suggestions HTML, which its terms require to be shown unmodified with the grounded reply; `web/`
   renders it isolated from the app DOM (e.g. a sandboxed iframe or shadow root). Those terms bar
   storing the suggestions, so the persisted block, history and replays omit them, and a live block
   with suggestions but no pages is not persisted at all. A turn without a search, whose search
   failed, or whose search returned neither pages nor suggestions has no `sources` block.

5. **`lodging`:** in a trip conversation every lodging request (where to stay, which hotel, a
   hotel near a point, prices or availability) quotes live stays from the official trivago MCP,
   with no need to name trivago. Reuse the trip's dates, destinations and group where
   applicable. Ask for the relevant segment and exact child ages when the quote depends on them.
   The provider receives coordinates or a hotel name, dates, occupancy and search filters. The
   block keeps up to 12 offers, shown one at a time in the same swipe deck as place options:
   photo, stars, review rating, top amenities, stay total and nightly rate, conditions, distance
   to the searched point, advertiser and a link to the provider offer. The card credits trivago
   and dates the quote. Refreshing runs an explicit new search. Selecting a stay uses the offer
   stored in the owned conversation to preview a `quoted` accommodation activity; the Google
   place matching the hotel name within 300 m of the provider's coordinates gives the activity
   its address and map, and the stay is saved without a place when none matches. The exact stay
   total enters the estimated budget only on confirmation and only in the travel budget currency.
   When trivago fails (timeout, rate limit, unavailable or unverifiable data), the turn falls back
   to Google Places options and says prices could not be checked; an empty result or an area that
   cannot be located is answered directly. A question about the cheapest season or typical
   lodging cost reads `lodgingPriceTrends`, the provider's monthly nightly-rate forecast by star
   rating, answered in text as a trivago forecast that never enters the budget. trivago publishes
   no MCP quota, so searches run only on the traveler's request.

Reply text is Markdown, rendered without raw HTML or images (rendering rules in
[atlas.md](../../web/docs/design-system/pages/atlas.md)).

Before text streams, the turn reports its progress as SSE `status` events `{step, detail?}`, with
`step` one of `memory`, `understanding`, `thinking`, `trip`, `places`, `web`, `writing` and
`detail` the search query for `places` and `web`. `memory` appears only when the turn compacts
older history first. These are public steps only: planner intents, stages, and
operations never reach `web/`.

A traveler message may carry an optional `focus` (`date` and/or `activityId`) naming the trip day or
activity the traveler asked from (**Pedir ao Atlas**). It is valid only in a trip conversation, for a
date inside the trip and an activity of that trip; it shapes that turn's snapshot and is not stored.

## Non-negotiable product & security rules

1. **Confirmation before writes:** reads run automatically. Every write requires a persisted
   `pending` proposal and explicit confirmation. Recheck permissions and the proposed state
   before executing. If the change is stale, show the updated proposal for fresh confirmation.
   Persist proposal outcomes so retries and reloads cannot repeat a write. Trip creation links the
   conversation's `trip_id`. Trip deletion requires dedicated confirmation with the trip, period,
   and affected data visible, outside any batch.
2. **Streaming in the traveler's language:** chat responses stream incrementally to `web/` (SSE)
   in the reply language defined in [localization.md](./localization.md#atlas).
3. **Server-side only:** model calls live strictly in `api/` — API keys never reach `web/`.
4. **Provider-agnostic port:** `assistant/application/port/AiProvider` isolates the model behind
   an outbound interface; the initial adapter in `assistant/infrastructure/` targets the configured
   **Google Gemini API** so models or providers can be swapped without touching domain or use
   cases. Each operation has its own model and thinking level (`app.gemini.routes`):
   classification, compaction, and web search run on a light model, planning and prose replies on
   a stronger one. The traveler's "Caprichado" mode overrides only planning and replies.
5. **Token discipline & context compaction:**
   - Inject a compact structured snapshot (`UserProfile` + `Trip` metadata/`TripProfile` +
     lightweight activity summary without raw Google Places payloads).
   - System prompts instruct the agent to keep prose short and rely on structured blocks
     (`question`, `options`, `proposal`).
   - Run **transparent auto-compaction** when uncompacted turns/estimated tokens exceed a
     configurable threshold (plus a manual compact endpoint): summarize older turns into a
     structured `compacted_summary` anchored at `compacted_until_message_id`, so prompts only send
     `[compact snapshot + compacted_summary + recent uncompacted messages]` (`O(1)` token growth
     per turn) while preserving full visual history in the UI.
   - Automatic compaction never fails the turn: when it fails or another compaction holds the
     lease, the turn answers from the previous summary plus the newest uncompacted turns, and the
     next turn retries. A summary cut at the output cap is kept up to its last
     complete line, so the cursor still advances. Manual compaction still reports its failure.
6. **User isolation on every tool:** every assistant tool delegates to the owning bounded context's
   use cases with the authenticated `AuthPrincipal`, obeying the exact same ownership DoD as REST
   endpoints.
7. **Persisted conversation history (optional `trip_id`):** conversations and messages are stored in
   PostgreSQL (owned by the `assistant/` context) scoped to `ownerUserId`. `trip_id` is nullable at
   creation to support trip-less planning from the Dashboard and is populated automatically once a
   trip-creation proposal is confirmed. Each trip exposes one active conversation with an explicit
   "Nova conversa" action that archives the previous thread while keeping `conversation_id` records
   intact. "Conversas anteriores" lists the scope's non-empty archived threads and reopens them
   read-only: the API refuses new messages and proposal decisions there (409), so continuing a
   subject happens in the active conversation.
8. **Atlas parity:** a feature that lets the traveler read or change their own planning data ships
   its Atlas support in the same task: a read in the snapshot or the tool registry, proposals
   through the same use case as the manual flow, and live scenarios in plain traveler language.
   A task that leaves Atlas out states why. Interface controls such as session, conversation
   management, and account deletion stay outside the tool registry.

## Module placement

- **`api/` (`assistant/` bounded context):**
  - `domain/`: conversation (nullable `tripId`, compaction summary/cursor), message, structured
    blocks, and batch proposal/item confirmation state models (pure Java, no Spring/JPA/SDK).
  - `application/`: chat orchestration use cases, compact snapshot builder, context compaction
    service, tool registry, outbound `AiProvider` port.
  - `infrastructure/`: Gemini streaming adapter, JPA persistence for
    conversations/messages/proposals, SSE streaming, compaction, and proposal-confirmation REST
    controllers.
- **`web/` (`features/assistant/`):** spacious dedicated Atlas workspace accessible from the
  Dashboard ("Planejar viagem com o Atlas") and inside each trip workspace (tab/expanded mode
  alongside the itinerary; mobile-verified at `390x844`), SSE streaming consumer over `shared/api`,
  interactive `question` chips, animated one-at-a-time `options` deck, batch `proposal`
  confirmation cards, compaction controls ("Compactar conversa"), and "Nova conversa" action (see
  [user-flows.md](./user-flows.md)).
- **Production deploy:** `GEMINI_API_KEY` stored in Google Secret Manager and mounted into Cloud Run
  (required in `prod`, no default; see [../deploy.md](../deploy.md)).
- **Contract discipline:** streaming chat, compaction, and confirmation endpoints follow the
  `contract-first` skill before implementation.
