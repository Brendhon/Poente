# Domain Model — Poente

Personal travel planner domain concepts and phased extensions. Exact database schemas live in
`api/src/main/resources/db/migration/` as contexts are implemented.

## 1. Core entities (Phase 1 — MVP)

### Trip
- `id`: UUID
- `ownerUserId`: authenticated user identifier (strict single-owner isolation; collaborative editing
  is out of scope, and read-only public sharing is deferred beyond the initial phases)
- `name`: required, 3–100 characters
- `description`: optional, 10–1000 characters when provided
- `country`: primary country ISO code + display name
- `destinations`: optional cities or regions (free text or tags) providing context for place search
  and AI recommendations
- `startDate`, `endDate`: ISO local dates (`endDate >= startDate`)
- **Date-range integrity guard:** updating `startDate` or `endDate` is rejected when existing
  activities fall outside the new `[startDate, endDate]` range, returning a structured error with
  the count of affected activities so the user adjusts them first.
- **Derived status** (computed from current date vs. `[startDate, endDate]`):
  - `past`: ended before today
  - `active`: today falls within `[startDate, endDate]`
  - `future`: starts after today
- **Dashboard filter values:** `all`, `past`, `active`, `future`

### Activity
- `id`: UUID
- `tripId`: owning trip UUID
- `type`: one of 5 top-level categories (`ActivityType`):
  - `accommodation` (Acomodação — hotels, hostels, inns, resorts)
  - `transportation` (Transporte — flights, airports, trains, car rentals, parking)
  - `food` (Alimentação — restaurants, cafes, bakeries, markets)
  - `leisure` (Lazer — attractions, museums, parks, trails, beaches, entertainment)
  - `other` (Outro — shopping, pharmacy, banking, health, general services)
- `subType`: optional fine-grained `PlaceSearchType` (see [google-places.md](./google-places.md))
- `title`: required display title (pre-filled with `place.displayName` when selected from Google
  Places; editable or entered manually for events without a Place ID such as flights or free time)
- `place`: optional selected place snapshot (external place ID, display name, formatted address,
  latitude/longitude, rating, opening hours, price level, contact/website metadata, and
  `openingHoursAsOf`, the lookup date of hours copied from an earlier trip; absent when current)
- `startDate`, `endDate`: ISO local dates contained within the owning trip's `[startDate, endDate]`
  (`endDate >= startDate`)
- `startTime`, `endTime`: optional local times; when both are provided on the same day,
  `endTime > startTime`. Omitting times represents an all-day or unscheduled activity.
- `description` / `notes`: optional free text

### Itinerary rules (pure domain logic)
- **Multi-day coverage:** activities spanning multiple days (`endDate > startDate`, notably
  `accommodation`) appear as a top-of-day banner/section on every covered date in
  `[startDate, endDate]`.
- **Untimed items:** single-day activities without start/end times appear in an all-day /
  unscheduled section at the top of their `startDate`.
- **Chronological sorting:** timed activities on each day are sorted ascending by start time.
- **Daily duration:** sum of `(end - start)` durations across timed, non-`accommodation` activities
  for that day.
- **Time conflict detection:** adjacent sorted timed activities overlap when
  `current.end > next.start`. `accommodation` and untimed activities are excluded from overlap
  detection so multi-day lodging never produces false conflicts with daytime activities.

### Moving activities between days (Phase 2)

A day move takes single-day activities from one date to another within the same trip.
Accommodation and activities spanning multiple dates are ineligible. Only the dates change,
so each activity keeps its local times, including omitted times. Overlaps are advisory.
Apply the confirmed selection atomically so a failed move leaves the itinerary intact.
Moves confirmed together, such as swapping two days, are checked as one: an activity leaving
a day never overlaps there, and either every move applies or none does.

### Reusing a place (Phase 2)

An activity with an external place ID in another trip owned by the same user can supply
the place for a new activity. Dates, participation, notes, costs, and booking details belong
to the individual visit and follow the new activity's creation flow.

- `GET /trips/{tripId}/previous-places` lists a capped set of places (`PreviousPlaces.LIMIT`),
  one per place ID. Places from
  trips that share a destination (accent- and case-insensitive) come first, then the same
  country, then the rest; the latest use wins within each group.
- Reused opening hours keep their original lookup date, or take the source activity's last save
  date. The UI and Atlas present them as historical.
- Atlas reads the same list through `previousPlaces` (destination and country matches only) and
  attaches one to a `createActivity` proposal by `placeId`; the server resolves the snapshot from
  the traveler's own trips, never from model output. Any other `placeId` (a searched place or an
  option card the traveler picked) is resolved from current Google Place Details, so its opening
  hours carry no lookup date; an ID Google does not resolve goes back to the planner as a
  correction.

## 2. Personalization profiles (Phase 2)

Structured context persisted for the authenticated user and each trip so manual planning and the AI
assistant avoid repeating basic questions.

### User Profile (`UserProfile`)
- `userId`: owning authenticated user UUID (`1:1` with user)
- `birthDate`: optional ISO local date (used for age-appropriate activity pacing and suggestions)
- `mobilityAccessibility`: structured accessibility level (`none` | `limited_walking` | `wheelchair`
  | `stroller` | `other`) plus an optional free-text note
- `travelInterests`: list of selected style/interest tags (e.g., nature, gastronomy, culture,
  adventure, shopping, family)
- `preferredPace`: optional default travel pace (`relaxed` | `balanced` | `intense`)
- `onboardingCompletedAt`, `onboardingSkippedAt`: optional timestamps recording whether the
  first-access onboarding was completed or skipped (profile remains editable afterwards)

### Trip Profile (`TripProfile`)
- Optional structured planning profile attached to `Trip` (optional on manual creation; fillable or
  updatable via trip settings or the AI assistant):
  - `travelerCount`: optional number of unnamed travelers (minimum 1 when set)
  - `groupComposition`: optional (`solo` | `couple` | `family_with_kids` | `friends` | `group`)
  - `budgetTier`: optional (`budget` | `moderate` | `comfort` | `luxury`)
  - `pace`: optional trip-specific override (`relaxed` | `balanced` | `intense`)
  - `tripInterests`: optional list of trip-specific interest tags
  - `groupConstraints`: optional free-text or structured group accessibility/dietary/scheduling
    constraints

## 3. Rich planning extensions (Phase 3)

Built on top of trips, profiles, and activities without breaking Phase 1–2 contracts:

### Travelers
- A saved traveler is private to the trip owner and stores a display name plus optional age
  group, pace, interests, and practical travel needs. The owner uses their existing `UserProfile`.
  Companions require no Poente account.
- A trip traveler has a trip-scoped identity and editable preferences. Adding a saved traveler
  copies their preferences into the trip. Editing or removing the saved profile preserves
  existing trip copies. Reusing a previous roster resolves linked people to their current saved
  profiles when available and copies trip-only people from the source trip.
- The headcount sums the named roster and the unnamed count in `TripProfile.travelerCount`.
  Identifying an unnamed traveler consumes one place in that count. Adding a new person increases
  the total by one. Removing a named traveler removes that person from the group. Use a minimum
  divisor of one for cost estimates.

### Activity participation
- New activities default to all travelers. For future activities this selection follows the
  trip roster. A specific selection contains only traveler identities from the same trip, with
  additions to the roster requiring explicit selection. Existing activities without participation
  data remain unspecified until reviewed.
- Removing a traveler from the trip updates future participation and preserves the resolved
  participation of past activities. Show impacts on future activities, including booked items,
  before confirming. Removing someone from one activity affects only that activity.
- Edits to participation preserve recorded costs and apply only to the Poente itinerary. The
  trip-wide per-person estimate follows the trip headcount.

### Item lifecycle status
- Added to `Activity` and `Option`: `idea` -> `quoted` -> `chosen` -> `booked`.

### Costs & automatic FX conversion
- `Trip.defaultCurrency`: ISO currency code (e.g., `BRL`) for trip-wide totals.
- Optional cost (`amount`, `currencyCode`) attached to activities and comparison options.
- Automatic conversion into `Trip.defaultCurrency` via an outbound `ExchangeRateProvider` port in
  `api/` backed by cached external exchange rates, computing total trip cost and per-person
  breakdown. When the FX provider is unavailable, `web/` degrades gracefully by showing unconverted
  totals grouped by currency.
- **UNVERIFIED:** the specific free external FX rate provider to adapt behind
  `ExchangeRateProvider` is not yet selected and should be settled in a short Mode 2 technical study
  before implementing `AF-13`.

### Decision slots, comparison options & conditions
- **`DecisionSlot`:** a trip-scoped decision container (e.g., lodging in Lisbon, round-trip flight,
  guided tour) holding multiple competing `Option` records before committing.
- **`Option`:** candidate alternative tracking title, `source` (`agency` vs. `direct`), optional
  place snapshot, cost (`amount`, `currencyCode`), lifecycle `status` (`idea..booked`), structured
  `Conditions` (fare rules, baggage allowances, cancellation window, refundability, rescheduling
  terms), and free-text notes.
- **Promotion to itinerary:** marking an option as `chosen` or `booked` can promote or link it to an
  itinerary `Activity`, keeping the itinerary clean while preserving compared quotes and conditions.

### Assistant history
- Conversations, messages, structured response blocks (`question`, `options`, `proposal`), and
  write-proposal states are persisted in PostgreSQL under the `assistant/` bounded context
  ([ai-assistant.md](./ai-assistant.md)).
- `tripId` on a conversation is optional so users can start planning before creating a trip;
  confirming a trip-creation proposal automatically links the conversation to the newly created
  `tripId`.
- Conversations track compaction state (`compactedSummary`, `compactedUntilMessageId`) so long
  threads maintain constant prompt token usage without truncating the stored UI history.
