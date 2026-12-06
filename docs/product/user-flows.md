# User Flows — Poente

Core user journeys for the web application (all user-facing UI copy in **pt-BR**, no i18n
overhead).

## 1. Authentication (Google Sign-In) — Phase 1

- Public sign-in screen with "Entrar com Google" (Google Identity Services).
- `web/` reads public `VITE_GOOGLE_CLIENT_ID` alongside `VITE_API_BASE_URL` from build-time
  configuration (zero build-time secrets) and sends the Google ID token to `api/` (`POST /auth/google`).
- `api/` validates the Google token against `GOOGLE_CLIENT_ID`, upserts/resolves the user record,
  and issues a signed Poente session JWT (7-day expiry; no refresh token in MVP).
- `web/` stores the JWT and user summary through `shared/session/` (`localStorage`), redirects
  unauthenticated visitors on guarded routes to sign-in preserving the intended path as `next`, and
  clears user-scoped session keys on sign-out or `401`.

## 2. User Profile & First-Access Onboarding — Phase 2

- On first login after Google Sign-In (when neither `onboardingCompletedAt` nor
  `onboardingSkippedAt` is set), show optional birth date, mobility preferences, travel interests
  and preferred pace on one page using the same field groups as Profile settings.
- Includes a prominent **"Pular por agora"** action so visitors are never blocked from reaching the
  dashboard.
- A Profile settings screen accessible from the App Shell lets users review or update these
  preferences at any time.
- In Phase 3, **Meu perfil → Viajantes salvos** manages reusable companions. The **Eu** entry in the
  trip traveler picker uses the owner's profile.

### Account deletion

- **Configurações → Conta → Excluir conta** shows the scope of deletion and asks for fresh
  Google authentication for the same account and dedicated confirmation. Deletion removes the
  Poente account and its owned data, ends the local session, and invalidates its existing tokens.
  New account-owned data, including Atlas history and proposals, follows the same deletion flow.

## 3. Trip Dashboard — Phase 1 (extended in Phase 2)

- Lists the authenticated user's trips with status filters: **Todas** (`all`), **Ativas**
  (`active`), **Futuras** (`future`), **Passadas** (`past`).
- Handles all four list states: loading skeleton, error with retry, empty workspace, and empty
  filter match.
- Quick actions to create a trip manually or launch **"Planejar viagem com o Atlas"** directly into
  the spacious Atlas workspace; clicking a trip opens its detail workspace.

## 4. Trip Creation & Settings — Phase 1 (extended in Phases 2–3)

- Show the name, country and dates first. Provide optional sections for trip details, travelers
  and planning preferences.
- Trip settings screen supports editing metadata/profile and deleting a trip behind explicit
  confirmation.
- Attempting to narrow trip dates when activities exist outside the new range displays a clear
  validation message stating how many activities must be moved or removed first.
- **Viajantes** is available during trip creation and from the trip workspace and settings. Add,
  edit or remove one person at a time. **Adicionar pessoa** increases the total.
  **Identificar quem já está no grupo** fills one of the unnamed places and keeps the total.
- Reusable companions can be added from saved people or through **Usar viajantes de outra viagem**
  to review and select people from an earlier roster. **Salvar para próximas viagens** is optional
  for a trip-only traveler. **Remover da viagem** previews the impact on the itinerary before
  confirmation. See [traveler and roster rules](./domain-model.md#travelers).

## 5. Day-Grouped Itinerary & Activity Forms

- Trip detail screen displays each trip day in order:
  - Top-of-day banner/section for multi-day activities covering that date (notably `accommodation`).
  - All-day / unscheduled section for single-day activities without start/end times.
  - Chronological timed schedule showing daily duration (excluding `accommodation` and untimed
    items) and highlighting time overlaps.
- Show title, category, date and status first. Keep place search, subtype, end date, times and
  notes in optional sections. A day agenda follows the selected date.
- Google Places Autocomplete and Place Details can supply the location and title. **Locais de
  viagens anteriores** lists reusable places, with matching destinations first. Selecting one
  keeps the date from the form and labels opening hours from the earlier lookup as historical.
- Show the activity lifecycle status in the itinerary and let travelers update it in the activity
  actions menu or edit form. A status update records the traveler's planning state.
- Activity detail view displays place metadata (address, rating, opening hours, website) when
  present and allows editing or deletion.
- **Adicionar neste dia** opens activity creation with the selected day filled in.
- In Phase 2, **Mover atividades** in the day header lets the user select
  [eligible activities](./domain-model.md#moving-activities-between-days-phase-2) and a destination
  date. Preview the selection at its original times alongside the destination schedule and flag
  overlaps. The user can deselect items or accept a conflict before confirming the move.
  In Phase 3, highlight booked items and explain that the change applies only to the Poente itinerary.
- In Phase 3, the activity form and details show **Participantes**. The form defaults to
  **Todos os viajantes** and offers **Selecionar pessoas** from the trip roster. The details offer
  **Editar participantes**. A link to the trip's **Viajantes** section handles missing people.
  See [activity participation rules](./domain-model.md#activity-participation).

## 6. Atlas — AI Travel Assistant — Phase 2

- Dedicated spacious **Atlas** workspace accessible both from the **Trip Dashboard**
  (**"Planejar viagem com o Atlas"**, starting with no `tripId`) and from **inside a trip
  workspace** (dedicated tab or expanded mode alongside the itinerary; responsive on mobile
  `390x844` with zero horizontal overflow).
- **Pedir ao Atlas** opens the trip conversation with the relevant day or activity in context
  when launched from that item.
- When a trip-less conversation confirms a trip-creation proposal, `api/` creates the trip
  (including any collected Trip Profile), links the conversation's `tripId` automatically, and
  `web/` transitions into that trip's workspace preserving the conversation thread.
- Acts as an interrogative travel specialist grounded in the user's `UserProfile`, `Trip`
  metadata/`TripProfile`, and current activities so it only asks for missing information.
- Streams assistant replies incrementally in pt-BR (SSE) and renders 3 standardized interactive
  blocks alongside concise text:
  1. **Interactive question (`question`):** clickable quick-reply chips (single or multi-select) plus
     free-text fallback.
  2. **Animated options deck (`options`):** presents suggested tours, restaurants, or stays
     (enriched with Google Places metadata) **one option at a time with simple transitions**,
     allowing the user to select or skip each option before feeding selections back into the
     conversation. Phase 6 turns it into a keep/discard deck with the reason on each card (see
     [Visual discovery](#9-visual-discovery--phase-6)).
  3. **Write confirmation card (`proposal`):** shows the proposed changes and supports per-item
     approval, **"Confirmar todas"**, or **"Recusar"** for eligible batches. Confirmed changes refresh
     the affected data, and resolved states persist across reloads. See
     [confirmation rules](./ai-assistant.md#non-negotiable-product--security-rules).
- Context & token controls: displays a subtle divider when auto-compaction has summarized older
  turns, plus manual **"Compactar conversa"** and **"Nova conversa"** actions.

## 7. Rich Planning & Shareable Summary — Phase 3

- Enter an optional cost on each activity. The workspace and Atlas present the total of entries
  with an amount as an estimate in the [trip budget currency](./domain-model.md#trip-budget).
  The traveler count is required to present an estimated average.

### Shareable summary

In **Compartilhar roteiro** (accessible directly from the trip workspace header), the owner previews
the public itinerary and can include cost estimates independently of roster visibility. The owner
can hide the roster, share the count, or share the count and names. Sharing names exposes the live
roster to anyone with the link. An active link can be shared with trip title and dates through the system
share sheet, copied as a raw URL, or copied as a ready-to-paste invitation message; guests opening
`/itinerary#<token>` can also forward or copy the link and see a read-only live-updated indicator.
Calendar subscriptions offer one-tap `webcal://` subscription and native sharing alongside manual
URL copying. Each feed event carries the activity title, times, place (`LOCATION`, `GEO`), and notes
plus the Google Maps link (`DESCRIPTION`); the page warns that anyone with the link sees them.

After a day move succeeds in the itinerary or Atlas, **Compartilhar alteração** previews the
activities actually moved, their original and new dates, and any scheduled times. The traveler
can add an itinerary activity as a meeting point. Share or copy exactly the preview, with private
notes excluded. This message can be shared even while the itinerary is private.

## 8. Installable PWA — Phase 1

- Web manifest using `web/public/icon-192.png` and `web/public/icon-512.png` (`purpose: "any"`),
  `web/public/icon-maskable-192.png` and `web/public/icon-maskable-512.png` (`purpose: "maskable"`),
  and opaque `web/public/apple-touch-icon.png` (`180×180`), with dark-first responsive mobile layout
  verified at `390x844` with zero horizontal overflow.
- Offline Service Worker caching is explicitly deferred beyond the initial phases.

## 9. Visual Discovery — Phase 6

Rationale and cost limits: [visual discovery study](../studies/visual-discovery/study.md).

- **Atlas deck:** each card shows the place's photos, its details, and Atlas's short reason it fits,
  so the traveler reads and decides on the same card. **♥ Quero** or a swipe right keeps it,
  **✕ Descartar** or a swipe left discards it; arrow keys and buttons keep working, and reduced
  motion drops the swipe animation. Kept places become one proposal to confirm, following the
  [structured response protocol](./ai-assistant.md#structured-response-protocol). When every card
  is discarded, **Ver outras opções** asks for new places.
- **Trip cover:** the dashboard trip card and the workspace header show a photo of the trip's
  destination with its credits; with no photo they keep the plain layout.
- **Itinerary thumbnails:** an activity with a linked place shows a small photo with its credits on
  its itinerary card, loaded only while on screen. Once the monthly photo budget is used up, cards
  show the category icon instead.
