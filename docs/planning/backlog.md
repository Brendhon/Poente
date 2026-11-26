# Backlog — Poente

Tasks are ordered by dependency. Keep each item small enough to implement and verify in a focused
`ship-task` session. Product rules live in [../product/README.md](../product/README.md).

## Phase 1 — MVP

### - [x] `AF-01` — Google Sign-In & Session JWT (`auth/`)
- **Scope:** `api`
- **Depends on:** None
- **Goal:** Implement Google ID token verification, user upsert persistence (`V2`), signed 7-day
  session JWT issuance, and bearer JWT authentication filter in `SecurityConfig`.
- **Acceptance criteria:**
  - `POST /auth/google` validates Google ID token against `GOOGLE_CLIENT_ID`, upserts user in
    PostgreSQL, and returns a signed JWT + user profile; invalid tokens return structured `401`
    `ApiErrorResponse`.
  - `GET /auth/me` returns the authenticated `AuthPrincipal` profile when a valid bearer JWT is
    supplied and `401` when absent, malformed, or expired.
  - `allowEmptyShould(true)` is removed from `ArchitectureRulesTest` for both `@RestController` and
    `@Entity` checks.
  - `api/` gate (`spotless:apply verify` on PostgreSQL + Flyway) passes with unit and integration
    tests covering token validation, user upsert idempotency, and JWT filter rejection cases.

---

### - [x] `AF-16` — Design System Tokens, App Shell & Core Shared UI Kit (`web/`)
- **Scope:** `web`
- **Depends on:** None
- **Goal:** Establish Poente's semantic design tokens in `index.css`, the `cn()` utility, the base
  authenticated app shell layout, and the foundational reusable UI primitives in `shared/ui/`
  following [web/docs/design-system/MASTER.md](../../web/docs/design-system/MASTER.md).
- **Acceptance criteria:**
  - `web/src/index.css` defines the semantic color, border, accent, feedback, and category tokens
    verified for WCAG AA contrast on dark surfaces, respecting `prefers-reduced-motion`.
  - `web/src/shared/ui/` provides `cn.ts`, `Button`, `Field` (`Input`, `Textarea`, `Select`),
    `Card` compound components, `Badge`, `ConfirmDialog` (Radix UI Dialog with focus trap, Esc
    handling, and accessible scrim), `Skeleton`, and `StateFeedback` (error+retry, empty, and
    no-filter-matches views).
  - Shared primitives enforce >= 44px mobile touch targets, visible focus rings, `lucide-react`
    icons with proper `aria-hidden` / `aria-label`, and zero imports from `features/`, `pages/`,
    `layouts/`, or `app/`.
  - `web/` gate (`pnpm gate`) passes with Vitest unit tests covering `cn`, `ConfirmDialog`
    accessibility/interaction, and `StateFeedback` states.

---

### - [x] `AF-02` — Google Sign-In Screen, Guarded Routes & Runtime `googleClientId`
- **Scope:** `vertical` (`web`, `deploy`)
- **Depends on:** `AF-01`, `AF-16`
- **Goal:** Deliver `googleClientId` via `/environment.json` at runtime, build the pt-BR Google
  Sign-In screen, protect authenticated routes preserving `next`, and handle session lifecycle.
- **Acceptance criteria:**
  - `web/public/environment.json`, `runtime-config.ts`, `deploy/apps/web/environment.json.example`,
    and `deploy/scripts/configure.sh` support `googleClientId` with zero build-time secrets.
  - Unauthenticated navigation to guarded routes redirects to sign-in with `?next=...` and returns
    the user to that path after successful Google Sign-In.
  - Authenticated header displays user info and sign-out action; sign-out and `401` responses clear
    only user-scoped session keys via `shared/session/`.
  - `web/` gate (`pnpm gate`), `deploy/` validation (`docker compose config -q` + `shellcheck -x`),
    and browser check (`390x844` + desktop) pass.

---

### - [ ] `AF-03` — Trips CRUD, Derived Status Filters & Ownership Isolation (`trips/`)
- **Scope:** `api`
- **Depends on:** `AF-01`
- **Goal:** Implement the `trips/` bounded context (`V3`) with create, list/filter, get, update,
  and delete operations strictly isolated by `ownerUserId`.
- **Acceptance criteria:**
  - Endpoints support creating, listing (`filter=all|active|future|past`), fetching, updating, and
    deleting trips with `name`, optional `description`, `country` (ISO code + name), optional
    `destinations`, and `startDate`/`endDate` (`endDate >= startDate`).
  - Derived status (`past`, `active`, `future`) is computed consistently in pure domain logic and
    tested across boundary dates.
  - Accessing, updating, or deleting another user's trip ID returns `404` with dedicated
    ownership-isolation integration tests on real PostgreSQL.
  - `api/` gate passes with OpenAPI schemas documented.

---

### - [ ] `AF-04` — Trip Dashboard, Creation Form & Settings
- **Scope:** `web`
- **Depends on:** `AF-02`, `AF-03`
- **Goal:** Build the authenticated pt-BR trip dashboard with status filter tabs, trip creation
  form, and trip settings screen with edit and confirmed deletion.
- **Acceptance criteria:**
  - Dashboard filters trips by **Todas**, **Ativas**, **Futuras**, and **Passadas**, handling all
    four states (loading skeleton, error + retry, empty workspace, no filter matches).
  - Trip creation and edit forms use React Hook Form + Zod validating required fields, optional
    `destinations`, and `endDate >= startDate`, plus unsaved-change protection (`isDirty` +
    `useBlocker`).
  - Trip deletion requires explicit user confirmation and navigates back to the dashboard after
    removal.
  - `web/` gate and browser check (clicking from `/`, desktop + `390x844` mobile) pass.

---

### - [ ] `AF-05` — Google Places v1 Autocomplete & Details (`places/`)
- **Scope:** `api`
- **Depends on:** `AF-01`
- **Goal:** Implement the `places/` bounded context wrapping Google Places API v1 autocomplete and
  place details behind authenticated endpoints with strict free-tier guardrails.
- **Acceptance criteria:**
  - Authenticated endpoints expose autocomplete (`input`, optional `locationBias`,
    `includedPrimaryTypes`, `sessionToken`) and normalized place details (`placeId`, optional
    `sessionToken`) using minimal `X-Goog-FieldMask` headers (never `*`).
  - Inputs validate non-empty queries, coordinates (`-90..90`, `-180..180`), and radius
    (`1..50000`m) before outbound calls.
  - Place Details responses are cached in a bounded short-TTL in-memory cache; timeouts and upstream
    failures map cleanly to `PLACES_UNAVAILABLE`, `PLACES_TIMEOUT`, and `PLACE_NOT_FOUND`.
  - `api/` gate passes with stubbed HTTP client tests covering field masks, cache hit/miss, and
    error mappings.

---

### - [ ] `AF-06` — Activities CRUD, Trip Date Guard & Itinerary Domain Rules
- **Scope:** `api`
- **Depends on:** `AF-03`
- **Goal:** Implement trip activities (`V4`), enforce trip date-range containment (including blocking
  trip date edits that would orphan activities), and compute itinerary grouping, multi-day banners,
  daily duration, and time conflicts in pure domain logic.
- **Acceptance criteria:**
  - Activities support the 5 categories, optional `subType`, required `title`, optional `place`
    snapshot, dates inside `[trip.startDate, trip.endDate]`, and optional `startTime`/`endTime`
    (`endTime > startTime` on same day when provided).
  - Narrowing a trip's dates when activities fall outside the new interval returns a structured `409`
    or `422` `ApiErrorResponse` including the affected activity count.
  - Itinerary endpoint returns days with multi-day/accommodation banners on every covered date,
    untimed items separated at day top, sorted timed activities, daily timed duration, and overlap
    flags excluding `accommodation` and untimed items.
  - Ownership-isolation tests verify foreign `tripId` / `activityId` access returns `404`, and
    `api/` gate passes.

---

### - [ ] `AF-07` — Day-Grouped Itinerary, Multi-Step Activity Flow & Installable PWA Check
- **Scope:** `web`
- **Depends on:** `AF-04`, `AF-05`, `AF-06`
- **Goal:** Deliver the complete MVP trip workspace with day-grouped itinerary, 3-step activity
  creation/edit flow (with optional Google Places search), activity detail view, and verified
  mobile/PWA experience.
- **Acceptance criteria:**
  - Trip workspace renders every day with multi-day/accommodation banners, untimed items section,
    chronological timed activities, daily duration, and clear visual overlap indicators.
  - Multi-step activity form guides category/subtype -> optional Google Places autocomplete/details
    (with `sessionToken` reuse) or manual skip -> title/dates/optional times/notes, plus edit and
    confirmed delete from activity detail view.
  - Trip settings surfaces a clear pt-BR message when date changes are blocked by activities outside
    the new range.
  - `web/` gate and browser check pass, including Lighthouse accessibility, installable PWA manifest
    check, and zero horizontal overflow at `390x844`.

---

## Phase 2 — AI Assistant & Advanced Places

### - [ ] `AF-08` — Google Places Text Search & Nearby Search Anchored to Trip Places
- **Scope:** `vertical` (`api`, `web`)
- **Depends on:** `AF-05`, `AF-07`
- **Goal:** Add Google Places API v1 `places:searchText` and `places:searchNearby` to `places/` and
  expose nearby/text recommendations in the activity place picker anchored to existing trip places
  (such as the user's hotel).
- **Acceptance criteria:**
  - `api/` exposes validated Text Search and Nearby Search (`locationRestriction` circle,
    `includedPrimaryTypes`, `DISTANCE`/`POPULARITY` ranking) with minimal field masks and mapped
    `ApiErrorResponse` error codes.
  - `web/` activity place picker allows switching between Autocomplete, Text Search, and "Perto de
    um local da viagem" anchored to any trip activity with coordinates.
  - Both `api/` and `web/` gates plus browser check pass.

---

### - [ ] `AF-09` — Gemini Streaming Adapter (`AiProvider`), Conversation Persistence & SSE Endpoint
- **Scope:** `api`
- **Depends on:** `AF-01`, `AF-06`
- **Goal:** Implement the Gemini streaming adapter behind `AiProvider`, persist trip conversations
  and messages in PostgreSQL (`V5`), build sliding-window trip context, and expose the authenticated
  pt-BR SSE chat endpoint.
- **Acceptance criteria:**
  - `assistant/` persists one active conversation per trip with an endpoint to archive it and start
    a new conversation (`conversation_id` preserved), plus history fetch endpoint isolated by
    `AuthPrincipal`.
  - Prompt builder injects a structured snapshot of the current trip/itinerary plus a bounded
    sliding window of recent messages to protect free-tier quotas.
  - SSE endpoint streams pt-BR chunks incrementally from `AiProvider` and persists the assembled
    assistant turn; upstream errors map cleanly without leaking secrets.
  - `api/` gate passes with ownership-isolation tests and stubbed `AiProvider` streaming tests.

---

### - [ ] `AF-10` — Assistant Read Tools & Persisted Batch Write-Proposal Confirmation
- **Scope:** `api`
- **Depends on:** `AF-08`, `AF-09`
- **Goal:** Wire tool calling inside `assistant/` so read tools execute automatically while write
  tools emit persisted single/batch proposals gated by idempotent confirmation and rejection
  endpoints.
- **Acceptance criteria:**
  - Read tools (get trip/itinerary, search/nearby places) run automatically through owning bounded
    context use cases scoped strictly by `AuthPrincipal`.
  - Write tool calls (create, update, delete activities — single or batch) never mutate data
    directly; they persist structured proposal items (`pending`) attached to the assistant message.
  - Confirmation endpoint supports approving selected item IDs or the full batch, executing each
    mutation via `trips/` use cases, marking items `confirmed` or `rejected`, and rejecting
    duplicate execution idempotently.
  - `api/` gate passes with unit/integration tests covering batch partial approval, rejection,
    idempotency, and cross-user isolation (`404`).

---

### - [ ] `AF-11` — Embedded AI Chat Drawer/Sheet & Interactive Batch Confirmation Cards
- **Scope:** `web`
- **Depends on:** `AF-07`, `AF-10`
- **Goal:** Build `features/assistant/` inside the trip workspace as a collapsible desktop side
  panel and dedicated mobile tab/sheet with SSE streaming, "Nova conversa", and interactive batch
  confirmation cards.
- **Acceptance criteria:**
  - Desktop renders a collapsible split-pane/drawer beside the itinerary; mobile (`390x844`) renders
    a dedicated tab/sheet with zero horizontal overflow.
  - Chat loads persisted history, streams live pt-BR SSE replies via `shared/api`, and supports
    starting a new conversation ("Nova conversa").
  - Pending write proposals render structured cards allowing per-item approval, "Confirmar todas",
    or "Recusar", updating itinerary queries immediately on confirmation and preserving resolved
    card states after reload.
  - `web/` gate and browser check (desktop + `390x844`) pass.

---

## Phase 3 — Rich Planning

### - [ ] `AF-12` — Trip Travelers & Activity Lifecycle Status (`idea..booked`)
- **Scope:** `vertical` (`api`, `web`)
- **Depends on:** `AF-07`
- **Goal:** Add trip traveler profiles (with derived headcount) and activity lifecycle status
  (`idea`, `quoted`, `chosen`, `booked`) across `api/` (`V6`) and `web/`.
- **Acceptance criteria:**
  - `api/` persists traveler profiles per trip (`name`, optional age group, optional
    pace/mobility/preference notes) and activity `status` (`idea | quoted | chosen | booked`),
    preserving backward compatibility for existing activities and enforcing ownership isolation.
  - `web/` allows managing travelers in trip settings/workspace and viewing/updating activity status
    badges in the itinerary and activity form.
  - `api/` gate, `web/` gate, and browser check pass.

---

### - [ ] `AF-13` — Trip Costs, Default Currency & Automatic FX Conversion
- **Scope:** `vertical` (`api`, `web`)
- **Depends on:** `AF-12`
- **Goal:** Add `Trip.defaultCurrency`, optional cost (`amount`, `currencyCode`) on activities, an
  outbound `ExchangeRateProvider` port with cached live FX rates in `api/`, and converted total +
  per-person cost summary in `web/`. *(Resolve `UNVERIFIED` free FX provider before starting.)*
- **Acceptance criteria:**
  - `api/` persists `defaultCurrency` on trips and optional cost fields on activities, computes
    converted totals and per-person breakdown using derived traveler headcount (minimum 1) via
    `ExchangeRateProvider` with rate caching.
  - When the external FX provider is unavailable or times out, `api/` returns unconverted
    per-currency totals with an explicit degraded flag instead of failing the trip view.
  - `web/` displays total trip cost and per-person cost in `defaultCurrency` (or grouped by currency
    with a clear pt-BR notice during FX degradation).
  - `api/` gate (with stubbed FX provider tests), `web/` gate, and browser check pass.

---

### - [ ] `AF-14` — Decision Slots, Comparable Options, Conditions & Itinerary Promotion
- **Scope:** `vertical` (`api`, `web`)
- **Depends on:** `AF-13`
- **Goal:** Implement `DecisionSlot`, comparable `Option` records (`agency` vs. `direct`),
  structured fare/cancellation/baggage conditions (`V7`), side-by-side comparison UI, and promotion
  of chosen/booked options into itinerary activities.
- **Acceptance criteria:**
  - `api/` provides CRUD for trip decision slots and their options (source, cost, status
    `idea..booked`, optional place snapshot, structured conditions: fare rules, baggage,
    cancellation window, refundability, rescheduling terms, notes) with strict ownership isolation.
  - Promoting a `chosen` or `booked` option creates or links an itinerary `Activity` carrying over
    title, place, cost, status, and notes without duplicating double-counted costs.
  - `web/` adds a comparison view inside the trip workspace showing side-by-side options with
    FX-converted total and per-person costs, condition highlights, and one-click promotion to the
    itinerary.
  - `api/` gate, `web/` gate, and browser check pass.

---

### - [ ] `AF-15` — AI Assistant Rich-Planning Tools & Shareable Trip Summary
- **Scope:** `vertical` (`api`, `web`)
- **Depends on:** `AF-11`, `AF-14`
- **Goal:** Extend assistant context and tools to reason over travelers, converted costs, decision
  slots, options, and conditions, and add a copyable pt-BR shareable trip summary for fellow
  travelers.
- **Acceptance criteria:**
  - Assistant prompt context and read tools include travelers, FX-converted cost summary, decision
    slots, options, and conditions; write proposals extend to creating/updating options and costs
    under the same persisted confirmation flow.
  - Trip workspace provides a one-click pt-BR shareable summary view/export (clean text/Markdown
    covering dates, destinations, day-by-day itinerary, and cost summary) with copy-to-clipboard
    feedback.
  - `api/` gate, `web/` gate, and browser check (desktop + `390x844`) pass.

---

## Out of scope (for now)

- **Public read-only shareable trip link:** tokenized view-only URL while keeping single-owner
  writes (`ownerUserId`); deferred until after Phase 3.
- **Offline PWA read cache (Service Worker):** background caching of itineraries for offline travel
  access; deferred beyond MVP installability.
- **Multi-user collaborative trip editing:** Poente remains strictly single-owner per trip.
- **Refresh token rotation / HttpOnly cookie auth:** deferred beyond the MVP 7-day JWT session.
