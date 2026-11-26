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
  latitude/longitude, rating, opening hours, price level, contact/website metadata)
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

## 2. Rich planning extensions (Phase 3)

Built on top of trips and activities without breaking Phase 1 contracts:

### Travelers
- Lightweight trip-scoped list of traveler profiles (`name`/label, optional age group, optional
  pace, mobility, and preference notes) with a derived `headcount` (minimum 1 when dividing costs).
- Profiles require no user accounts and feed both per-person cost calculations and AI
  recommendations.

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
- Conversations, messages, and write-proposal states are persisted per trip in PostgreSQL under the
  `assistant/` bounded context ([ai-assistant.md](./ai-assistant.md)).
