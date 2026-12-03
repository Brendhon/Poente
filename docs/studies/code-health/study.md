# Technical Study — Code Health of the Atlas and Itinerary Hotspots

## 1. Context & restrictions

- **Goal:** cut the cost of changing the files that are both large and frequently changed, so a
  feature touches one place instead of many. Hotspots were picked by size × commit frequency:
  - `api/`: `assistant/application/AtlasActions.java`, `AtlasPlanner.java`, `AtlasChat.java`,
    `assistant/infrastructure/persistence/ProposalStore.java`,
    `assistant/infrastructure/gemini/GeminiAdapter.java`,
    `assistant/infrastructure/web/AtlasController.java`.
  - `web/`: `features/trips/pages/TripWorkspacePage.tsx`, `features/trips/ui/TripForm.tsx`,
    `ActivityDetailSheet.tsx`, `ItineraryDaySection.tsx`, `TravelerRoster.tsx`,
    `features/assistant/model/proposal-view.ts`.
  - Out of scope: `web/src/features/trips/model/countries.ts` and `time-zones.ts` (data tables).
- **Restrictions:**
  - Bytes sent to the model (capability descriptions, `TripFields.DETAILS`, `PlanningSchema`,
    tool-result JSON from `AtlasActions.read`, corrections, `AtlasChat` context,
    `AtlasController.choiceMessage`) decide the Atlas validation cost
    (`api/docs/guidelines/quality.md`, "Atlas live evaluation"). Enum declaration order of
    `AtlasActions.Capability` sets the policy and schema order (`AtlasPlanner.java:97-100`,
    `PlanningSchema.java:52-77`).
  - `AtlasBytesTest` and `PlanningSchemaGoldenTest` pin those bytes against
    `api/src/test/resources/atlas/golden/`; a "no byte change" claim means those files are
    unchanged.
  - The itinerary read rows are positional and decoded by position in
    `MoveAmbiguity.java:395-403`; changing their shape silently breaks twin detection.
  - Wire values (`pending`, `confirmed`, `rejected`, `superseded`, `unavailable`,
    `remainingTravelerCapacity`, proposal card JSON) are read by `web/`; they stay identical unless
    a task flags a contract change.
  - One concern per commit; each slice runs the module gate and keeps the test count at or above
    the baseline taken before the first slice.

## 2. Diagnosis

### `api/` — one capability spread over many places

Adding a capability touches the enum and its description (`AtlasActions.java:93-167`),
`readOnly`/`acceptsEmptyRead` (`:176-192`), `EDITS` (`:221-227`), the `read`, `preview` and `apply`
switches (`:263`, `:543`, `:946`), the empty-edit key list (`:536-539`), `noRollbackFor`
(`:518-528`), the planner catch list, `reportRead`, read post-processing, proposal intercepts, the
target-key switch and card-mixing rules (`AtlasPlanner.java:125-138, 252-257, 297-337, 453-535`),
a dozen checks plus two exception lists in `ProposalStore.java` (`:55-68, 139, 283-312, 332-352,
366-405`), the strict args schema, prompt resources, `web/.../proposal-view.ts` and the live
checks.

Other findings:

- **Duplication:** day flattening ×3 (`AtlasActions.java:310, 447, 665`); remaining traveler
  capacity ×3 (`:602, 650, 915`) and slot counting copied in `ProposalStore.java:396-399`; boolean
  flag parsing ×3; cost formatting and validation (`:470, 701-711, 761, 786-792`); move date-pair
  key (`AtlasPlanner.java:485` / `ProposalStore.java:187`); search source limit
  (`GeminiAdapter.java:27` / `AtlasPlanner.java:746`); finish-reason mapping
  (`GeminiAdapter.java:183, 248`); streamed-capture fallback (`AtlasChat.java:233, 269`).
- **Layer leaks:** `ProposalStore.decide` (`:231-439`, 209 lines) runs the confirm use case from
  persistence, calling `AtlasActions` and `AtlasPlanner`; `AtlasController` resolves choices and
  modes (`:77-114, 256`). Rule 3 of `api/docs/guidelines/architecture.md` (contexts meet only
  through `..domain..`) is contradicted by `AtlasActions` imports and not enforced by
  `ArchitectureRulesTest`.
- **Dead code:** `AtlasPlanner.plan` 3-arg (`:113`), `clarify()` (`:789`), `AtlasChat.reply`
  4/5-arg overloads used only by tests, the `reuseTraveler` and `moveActivities` branches of
  `AtlasActions.apply` (unreachable from `ProposalStore.java:383`).
- **Special cases:** `onboardingAction` in generic `merge` (`AtlasActions.java:505`); status-only
  update inferred from `args.size()==2` (`:994`); status strings as literals in `ProposalStore`.
- **Silent failure:** `AtlasController.java:272` turns any `RuntimeException` into an SSE error
  with no log.
- **Nondeterminism:** the `savedTravelers` read builds a `Map.of` (`AtlasActions.java:283`), whose
  key order, and so the read's bytes, changes per JVM start (§5).

### `web/` — pages and components that own everything

- **Duplication:** day flattening at six sites with differing orders (`TripWorkspacePage.tsx:70,
  87`, `MoveActivitiesDialog.tsx`, `ItineraryOverview.tsx`, `ActivityDayAgenda.tsx`,
  `activity-move-summary.ts`, `AtlasTripLayout.tsx`); traveler total and plural written in
  several places; three near-copies of the activity card (`ItineraryDaySection.tsx:186, 249, 303`);
  `useMediaQuery` re-implemented (`TripWorkspacePage.tsx:119-127`).
- **Mixed concerns:** `TripWorkspacePage` (14 hooks, URL state, focus effects whose order is
  implicit), `TripForm` (18 hooks, request payload built in `ui/` at `:245-274`, stale-review
  recovery split across four files), `ActivityDetailSheet` (fetch, two mutations, auto-enrich
  effect and render), `TravelerRoster` (`persisted` flag forks two components in one body).
- **Label drift visible to users:** `proposal-view.ts:58-98` copies six label sets and diverges
  from the forms (`none`, `limited_walking`, `solo`; `other` collides between category and
  mobility).
- **Silent failure:** place auto-enrichment has no error handling and blocks retry.
- **Covered before refactoring:** persisted roster (`TripTravelersPage.test.tsx`),
  `TRAVELER_REVIEW_STALE` (that file and `CreateTripPage.test.tsx`), banner and untimed day
  sections and moved-activities feedback (`ItineraryDaySection.test.tsx`).

## 3. Decisions

### D01 — Target shape of `AtlasActions`

| Option | Pros | Cons |
|---|---|---|
| ✅ One handler per capability family (trip, traveler, activity, expense, profile, move, reads) owning read/preview/apply; `AtlasActions` dispatches; capability metadata as enum fields | A capability lives in one family file; constructor dependencies split per family | Wider diff; needs byte-pinning tests first |
| Private per-family methods inside `AtlasActions` | Small diff | File stays wide; dependencies stay at 20 |

- **Decision (`D01`):** family handlers, after byte-pinning tests. Enum order and descriptions stay
  unchanged.
- **Reopening trigger:** a family handler ends up with fewer than two capabilities.

### D02 — Confirm orchestration

- **Decision (`D02`):** move `ProposalStore.decide` orchestration into an application service;
  the store keeps SQL and locking. Card JSON, the deletion receipt and 409 semantics stay
  identical.

### D03 — Splitting large web components

- **Decision (`D03`):** pure logic moves to `features/*/model` with unit tests; stateful flows move
  to feature hooks (`useItineraryView`, auto-enrich, create-mode roster); repeated markup becomes
  presentational components. Tests for untested paths land before the refactor that touches them.

### D04 — Behavior changes taken in the same effort

- **Labels:** `proposal-view.ts` builds its labels from the trips and profile option lists,
  resolved per field; Atlas copy matches the forms.
- **Architecture rule 3:** ✅ keep the rule and enforce it in ArchUnit with an explicit,
  documented whitelist of the cross-context `application` dependencies the assistant needs;
  the alternative (rewording the rule away) loses the guard for every other context.
- **`savedTravelers` read:** ordered keys, like the itinerary read. Changes prompt bytes.
- **Place auto-enrichment failure:** visible, retryable state in the detail sheet.

## 4. Execution order

Each task pairs an `api/` track and a `web/` track that do not touch each other and may run in
parallel; inside a track the order holds.

| Task (Notion) | `api/` track | `web/` track |
|---|---|---|
| AF-46 Safety net | Byte-pinning tests: policy per scope, schema per stage, every `read` result, corrections, `choiceMessage`, chat context | Tests for persisted roster, `TRAVELER_REVIEW_STALE`, banner/untimed sections, moved-activities feedback |
| AF-47 Mechanical cleanup | Dead code; inline fully qualified names to imports | `proposal-view` exports/repeats; `TripForm` copies and manual-count helper; `getTravelerError` to `model/`; single `isMissing` in the sheet |
| AF-48 Deduplication | `AtlasActions` helpers; shared constants across planner, store, adapter and chat; status values as constants with identical wire strings | `dayActivities` helper keeping each site's order; `TripWorkspacePage` pure helpers to `model/`; `useMediaQuery` to `shared/hooks` |
| AF-49 Capability structure / day UI | Capability metadata as enum fields; family handlers (`D01`) | Activity card shell in `ItineraryDaySection`; `ActivityDetailSheet` presentational pieces and auto-enrich hook |
| AF-50 Confirm flow / trip form | `decide` to an application service (`D02`) | `TripForm` payload to `model/`; create-mode roster and stale recovery hook |
| AF-51 Controller / roster | Choice and mode resolution out of `AtlasController`; log the swallowed failure | Split `TravelerRoster` into persisted and draft |
| AF-52 Architecture / workspace | Enforce rule 3 with a whitelist (`D04`) | `useItineraryView` hook and header split in `TripWorkspacePage` |
| AF-53 Behavior changes | Ordered `savedTravelers` read (prompt bytes) | Unified Atlas labels; visible enrichment failure with retry |

## 5. Risks, `UNVERIFIED` & evidence

- **Verified:** Jackson 3 does not sort `Map.of` keys, so the `savedTravelers` read bytes vary per
  JVM start: separate starts of a standalone mapper wrote `page,size,self,items,total`,
  `size,page,total,items,self` and `size,self,items,total,page`. The API mapper writes
  `Map.of`'s salted iteration order
  (`AtlasBytesTest.savedTravelersReadFollowsTheJvmSaltedMapOrder`), which pins the read's content
  with sorted keys until AF-53 orders it.
- **`UNVERIFIED`:** whether `UserProfileValidationException` at confirm time escapes as a 500
  (absent from `ProposalStore.java:332-352`); settled by a test in task 3.
- **`UNVERIFIED`:** whether `keepMounted` on the hidden edit layout of `TripForm.tsx:627` is needed
  to keep field registration; settled in task 5.
- **Risk:** focus and scroll order in `TripWorkspacePage` (`:142-160`, `:460-463`) depends on call
  order; task 7 needs a browser check of overview→agenda, after a move and after closing the sheet.
- **Risk:** day flattening order decides which item a lookup finds first; the shared helper takes
  the order as an argument.
