# Technical Study — Visual Discovery (Atlas cards, swipe deck, place photos)

## 1. Context & restrictions

- **Goal:** answer traveler feedback that the app lacks images, that an Atlas recommendation forces
  a choice between reading the reply text and browsing the cards, and that choosing activities and
  stays should feel like a keep/discard deck. Product truth lands in
  [ai-assistant.md](../../product/ai-assistant.md), [user-flows.md](../../product/user-flows.md),
  [google-places.md](../../product/google-places.md) and
  [domain-model.md](../../product/domain-model.md); this file keeps the rationale.
- **What already exists (not re-planned):**
  - The `options` block is a one-card-at-a-time deck with keep/skip, `single` for a stay and
    `multi` for picks that add up (`web/src/features/assistant/ui/OptionsDeck.tsx`,
    `model/deck.ts`).
  - Each card on screen loads Place Details and a photo gallery (`PlacePhotoCarousel`), also used
    by the activity detail sheet (`web/src/features/trips/ui/PlaceDetailsCard.tsx`).
- **Gaps found in source:**
  - The "why it fits" lives only in the reply text above the deck: `reply-options.txt` asks the
    model to explain the cards "in card order", and `PlaceOption` carries only `placeId`,
    `displayName` and `formattedAddress` (`web/src/features/assistant/model/atlas-types.ts`). On
    mobile the text and the card never share the screen.
  - Skipping is the only way to discard, "Pular" reads as "later", there is no swipe, and a deck
    with every card discarded ends without a way to ask for more.
  - A pick only becomes the message "Escolhi: …"; turning it into an activity depends on the
    planner choosing to propose `createActivity` on the next turn
    (`api/src/main/resources/atlas/prompts/planner-policy.txt`).
  - Outside Atlas no photo is shown: `ItineraryActivityCard`, `TripCard`, `TripWorkspaceHeader`
    and `ItineraryOverview` render icons only.
- **Restrictions:**
  - Photo names and photo URIs expire and the provider's terms bar caching photo names; they never
    reach `PlaceDetailsResponse`, an activity snapshot, Atlas history, or the database. Place IDs
    may be stored.
  - Every `photoUri` the API resolves is one billed Place Details Photos event (Enterprise SKU,
    a small monthly free cap, then billed per thousand). Loading the image bytes from the returned
    URI is not a separate API call. One itinerary view with a thumbnail per activity would burn the
    free cap quickly, so cost is a design input, not a tuning detail.
  - Every photo shown keeps its `authorAttributions` credit and the "Google Maps" credit, including
    thumbnails.
  - Bytes sent to the model are pinned by golden tests and cost a live Atlas run to change
    (`api/docs/guidelines/quality.md`, "Atlas live evaluation").
  - Swipe and motion follow the global reduced-motion rule; keyboard and buttons stay first-class.

## 2. Decisions

### Why each card fits, on the card (`D01`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Options reply returns structured output: a short intro plus one `note` per card, stored on each `PlaceOption` | The reason sits on the card the traveler is looking at; one model call, as today; notes are model text, so storing them in history is allowed | Changes the persisted `options` block and the reply step from streamed text to structured output; golden bytes and live scenarios change |
| Planner writes the notes when it emits the `options` block | No extra model work at reply time | Planner runs before the cards' details are fetched and is the step most sensitive to prompt growth; notes would be thinner |
| Web splits the existing reply text per card by name matching | No API change | Brittle: the model rephrases names, merges places, and adds intro text |

- **Decision (`D01`):** each `PlaceOption` gains an optional `note` (one or two sentences, bounded
  length) rendered under the name on the card. The reply text keeps only a short intro and any
  "place not found" warning. Older turns without `note` render as today. **API contract change:**
  the `options` block, live SSE and history, gains `options[].note`.
- **Reopening trigger:** structured output makes the options reply noticeably slower than the
  streamed reply, or notes repeat the intro in live runs.

### Swipe deck (`D02`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Pointer Events on the existing card plus a CSS `transform`, with a distance threshold and explicit ✕ "Descartar" / ♥ "Quero" buttons | No dependency; reuses `deck.ts` transitions; buttons and arrow keys keep working for keyboard and screen readers | Some gesture code to own (threshold, vertical scroll vs horizontal drag) |
| Gesture library (e.g. a drag/spring package) | Physics for free | New dependency for one component; heavier bundle |

- **Decision (`D02`):** drag the card horizontally past a threshold to keep (right) or discard
  (left), animated with `transform` and `opacity` only; below the threshold it snaps back. The
  photo carousel keeps its own horizontal navigation, so the drag starts from the card body, not
  from the photo, unless a spike shows that both can share the area. The skip state in `deck.ts`
  becomes "discarded", with the same meaning: not picked. Single mode keeps "pick answers at once".
- **Reopening trigger:** gesture conflicts with the photo carousel or page scroll on real devices.

### Picks become a proposal; "Ver outras opções" (`D03`)

- **Decision (`D03`):**
  - After picks are sent, the next turn always ends with a `createActivity` proposal for the picked
    places, using `placeId` so the place snapshot is filled. When the day or time is missing, it
    asks once with a `question` block instead. This is a planner rule plus a check in the choice
    path, not a new write path: confirmation still goes through the proposal card.
  - When the traveler discards every card, the summary step offers "Ver outras opções". It sends a
    choice that asks for a new search excluding the `placeId`s already shown in that conversation
    turn.
  - The comparison of a few kept options side by side stays with the Icebox decision-slots task;
    this decision does not add a comparison view.
- **Reopening trigger:** travelers often want to keep a pick without adding it to the itinerary,
  which points to the decision-slots model instead.

### Photo cost and caching (`D04`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Thumbnail size (`maxWidthPx` around 400) for covers, plus a short-TTL in-memory cache of resolved `photoUri` per photo name and width in `places/infrastructure/`, plus a monthly photo budget guard | Repeat views within the TTL cost nothing; smaller images load faster; the guard keeps the free tier safe and the UI falls back to icons | URI cache TTL must stay inside how long the URI is valid; a guard needs a counter |
| Load only the photo on screen, no server cache | Simplest | Each itinerary scroll or dashboard visit re-bills every visible photo |
| Proxy and store image bytes | Cheapest repeat views | Storing photo content is outside what the terms allow |

- **Decision (`D04`):**
  - `GET /places/{placeId}/photos` gains an optional size (thumbnail or gallery) and an optional
    limit (one photo for covers).
  - Itinerary card thumbnails are intentionally out of scope: per-activity loads burn the monthly
    photo budget against the Atlas deck and crowd mobile cards with required attributions.
  - The API caches the resolved photo list (URIs and credits) in memory, keyed by place, width, and
    limit, with a TTL below the URI lifetime, and never persists it.
  - A budget guard counts billed photo events per calendar month and, once the configured cap is
    reached, answers with no photos so `web/` shows a short notice. The cap is set in config, below
    the free tier.
  - **Resolved:** the photo image response advertises a one-day `Cache-Control: max-age`, so the
    default `app.places.photo-cache-ttl` stays well inside the URI lifetime. The terms bar caching photo names
    and list only place IDs and coordinates as cacheable; keeping resolved URLs for a short,
    never-persisted TTL is an accepted trade-off, longer than the 15-minute details cache.
- **Reopening trigger:** billed photo events approach the cap in a normal month.

### Trip cover source (`D05`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Resolve the trip's first destination to a `placeId` once (Text Search) and store it on the trip; the cover is that place's first photo, falling back to the stay or the first activity with a place | Stable, relevant image; place IDs may be stored; one billed photo per cover view, cached by `D04` | Extra lookup when the destination changes; free-text destinations can resolve to the wrong place |
| Only the stay or first activity with a place | No new trip field | Empty for trips that are still being planned, which is when the dashboard most needs an image |
| Third-party stock photo API by destination name | No Places cost | New provider, key and attribution rules for one image |

- **Decision (`D05`):** add an optional destination `placeId` to `Trip`, resolved by the API when
  `destinations` changes and editable by picking another suggestion. The dashboard card and the
  workspace header show the cover with its credits; with no photo they keep today's look.
- **Reopening trigger:** wrong destination matches show up often in real trips.

## 3. Impact & target contract

- **`api/`:**
  - `options[].note` in the `options` block (live, history, golden bytes); options reply prompt and
    reply step change.
  - Planner rule and choice handling for picks-to-proposal and "Ver outras opções".
  - `GET /places/{placeId}/photos` size and limit parameters; URI cache; monthly photo budget guard.
  - `Trip` destination `placeId` (Flyway migration, `TripResponse`, Atlas trip read and
    `updateTrip` proposal through the same use case).
- **`web/`:**
  - `OptionsDeck` shows `note`, ✕/♥ buttons and swipe; summary step with "Ver outras opções".
  - `PlacePhotoCarousel` (or a thumbnail sibling) for the trip card and the workspace header,
    loaded only on screen, with credits.
- **`deploy/`:** a config value for the monthly photo budget; no new secret.

## 4. Risks, `UNVERIFIED` & evidence

- **Resolved (`D04`):** a returned `photoUri` image advertises a one-day `Cache-Control: max-age`;
  the URI cache TTL stays below it (see `D04`).
- **Resolved:** `photos` in the Place Details field mask is an IDs-only field and does not move
  the details request to a higher-priced SKU; each media request is a Place Photos event.
- **`UNVERIFIED`:** structured output on the options reply step with the current provider and its
  latency. Settle with a spike before `D01` is coded.
- **Risk:** the swipe gesture competing with vertical scroll inside the Atlas overlay on mobile.
- **Evidence:**
  - `web/src/features/assistant/ui/AtlasTurn.tsx` (text first, then blocks), `OptionsDeck.tsx`,
    `model/deck.ts`, `model/atlas-types.ts` (`PlaceOption`).
  - `api/src/main/java/com/poente/api/assistant/application/AtlasChat.java` (`optionsReply`),
    `AtlasPlanner.java` (`onOptions`), `api/src/main/resources/atlas/prompts/reply-options.txt`.
  - `api/src/main/java/com/poente/api/places/application/GetPlacePhotosUseCase.java`,
    `places/domain/PlacePhoto.java`, `places/infrastructure/client/GooglePlacesClientAdapter.java`
    (`photoUri`, details cache).
  - Place Photos (New), "You cannot cache a photo name":
    <https://developers.google.com/maps/documentation/places/web-service/place-photos>.
  - Places SKU details and pricing (Place Details Photos is an Enterprise SKU with a monthly free
    cap): <https://developers.google.com/maps/billing-and-pricing/sku-details/places>,
    <https://developers.google.com/maps/billing-and-pricing/pricing>.
