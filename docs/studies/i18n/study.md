# Technical Study — Internationalization (pt-BR / en)

## 1. Context & restrictions

- **Goal:** make every traveler-facing surface (web UI, Atlas replies, Google Places results)
  available in `pt-BR` and `en`, with the product rules and glossary defined in
  [localization.md](../../product/localization.md).
- **Starting point:**
  - `web/` copy is written inline in JSX and in `features/*/model/*.ts` (option labels, error
    mappers, Zod messages). There is no catalog or i18n library.
  - `'pt-BR'` is hard-coded in date-fns (`ptBR`), `Intl.*` (`NumberFormat`, `DateTimeFormat`,
    `DisplayNames`), `localeCompare`, `toLocaleLowerCase`, and the Google Sign-In button.
  - `api/` has no `MessageSource`, `LocaleResolver`, `Accept-Language` handling, or locale column.
    Atlas prompts, several Atlas server literals, and the Google Places `languageCode` are fixed
    to pt-BR.
- **Restrictions (settled product decisions, not options):**
  - Routes keep no language prefix, so locale lives in client state and the account, never in
    the URL.
  - Currency stays independent of language.
  - API error `message` stays developer-facing; `web/` keeps translating error `code`s.

## 2. Decisions

### Web i18n library (`D01`)

| Option | Pros | Cons |
|---|---|---|
| ✅ `i18next` + `react-i18next` | Plural and interpolation built in; namespaces; strict key typing through `CustomTypeOptions` module augmentation; works outside React (`i18next.t`) for React-free `model/` code; wide ecosystem | Runtime library weight; ICU syntax only through a plugin (not needed for two languages) |
| FormatJS (`react-intl`) | Full ICU MessageFormat; uses native `Intl` | Typing message ids needs extra tooling; imperative use outside React needs a separate `createIntl` instance; more verbose `<FormattedMessage>` / `defineMessages` call sites |
| Lingui | Small runtime; compile-time catalogs; source-string extraction | Adds a Babel/SWC macro and an extract/compile step to the Vite build and to the gate |
| Hand-rolled typed dictionary | Zero dependency; full type safety | Re-implements plurals, interpolation, language switching, and lazy loading |

- **Decision (`D01`):** adopt `i18next` + `react-i18next`, initialized once in
  `web/src/shared/i18n/` and composed by `app/` providers (AF-65).
- **Reopening trigger:** a third language with plural rules that i18next's built-in plurals
  cannot express, or measured bundle weight from the library becoming a performance finding.

### Catalog structure & typing (`D02`)

- **Decision (`D02`):**
  - One namespace per feature plus shared copy: `common` (shared UI, layouts, pages), `auth`,
    `profile`, `trips`, `assistant`. Catalogs are TypeScript modules exported `as const` in
    `web/src/shared/i18n/catalogs/<locale>/<namespace>.ts`, not JSON: TypeScript widens JSON
    strings to `string`, which would lose i18next's `{{placeholder}}` typing.
  - `pt-BR` is the source catalog and the type source: `CustomTypeOptions.resources` points at
    the `pt-BR` modules, so a missing or misspelled key or placeholder fails `tsc`. Each `en`
    module satisfies the shape of its `pt-BR` twin.
  - A Vitest parity test fails the gate when `en` and `pt-BR` differ in keys, `{{placeholders}}`,
    or plural forms, or when either has an empty string.
  - React-free `model/` code never imports React hooks: it either returns translation keys (with
    interpolation values) for the caller to render, or receives a `t` function. Zod schemas carry
    keys as messages and the form layer translates them.
  - Enumerated codes (pace, status, categories, interests) map to catalog keys such as
    `profile:pace.relaxed`, replacing the inline label constants.
- **Reopening trigger:** a namespace grows large enough that lazy loading per route measurably
  improves first load.

### Language resolution & persistence (`D03`)

| Option | Pros | Cons |
|---|---|---|
| ✅ `users.preferred_locale` exposed on `GET /auth/me` + dedicated update endpoint | Known at boot (the session user is already fetched and cached in `poente:user`) before any profile request; changing language sends one field | New small endpoint in `auth/` |
| `UserProfile.preferredLocale` on `GET`/`PUT /profile` | Reuses an existing contract | Language known only after `/profile` loads; `PUT /profile` is a full upsert, so switching language resends the whole profile |

- **Decision (`D03`):**
  - New Flyway migration adds nullable `users.preferred_locale` with
    `CHECK (preferred_locale IN ('pt-BR', 'en'))`. `AuthUserResponse` gains nullable
    `preferredLocale` (always serialized, `null` when unset); `PUT /auth/me/locale` with
    `{ "preferredLocale": "pt-BR" | "en" }` updates it for the principal and returns the updated
    `AuthUserResponse`, or `400 VALIDATION_ERROR` for a missing or unsupported value (AF-64).
    **API contract change.**
  - `api/` resolves the request language as: authenticated user's `preferredLocale` →
    `Accept-Language` (`en*` → `en`) → `pt-BR`.
  - `web/` resolves the active language in the order owned by
    [localization.md](../../product/localization.md#resolution-order). An explicit selector
    choice is stored under `poente:locale` through `appLocalStorage`; sign-out keeps it, per the
    selective cleanup rule in [storage.md](../../../web/docs/guidelines/storage.md).
  - After sign-in, a `null` `preferredLocale` is filled with the active language; a set value
    wins and replaces the device choice.
  - `<html lang>` and `document.title` follow the active language.
- **Reopening trigger:** a need to localize anonymous server-rendered output beyond
  `Accept-Language`, or more than two supported languages.

### Formatting (`D04`)

- **Decision (`D04`):**
  - A single `shared/i18n` map resolves each supported language to its formatting locale:
    `pt-BR` → date-fns `ptBR` / `Intl` `'pt-BR'`; `en` → date-fns `enUS` / `Intl` `'en-US'`.
    Every hard-coded `'pt-BR'` and `ptBR` in `web/src` reads from it (AF-66).
  - Date patterns that embed Portuguese grammar (`"EEEE, d 'de' MMMM"`) move to date-fns
    localized tokens (`PPP`, `PP`, `p`) or to per-language pattern strings in the catalog.
  - Country, currency, and time-zone names come from `Intl.DisplayNames` in the active language;
    sorting uses `Intl.Collator` of the active language.
  - Money keeps the trip currency; only `Intl.NumberFormat`'s locale changes.
  - Google Sign-In receives the active language in its `locale` option.
- **Reopening trigger:** travelers ask for a regional English variant (for example 24-hour
  times), which would split `en` into region-specific formatting locales.

### Atlas language (`D05`)

| Option | Pros | Cons |
|---|---|---|
| ✅ Keep the pt-BR prompt set, add a reply-language directive | Preserves the prompt set and corrections tuned by the live scenario matrix; one set to maintain | Instructions and reply language differ in `en` turns; the directive must be explicit and tested |
| Rewrite all prompts in English | English is the common instruction language for LLMs | Large churn; risks regressing every tuned pt-BR scenario |
| One prompt set per language | Each language fully native | Doubles prompt maintenance and live-scenario tuning |

- **Decision (`D05`):**
  - Prompts and `atlas/prompts/corrections.properties` stay in pt-BR. Corrections are read only
    by the planner model, never by the traveler, so they need no English equivalent.
  - The snapshot carries the account language, and the reply prompts carry a directive: reply in
    the account language unless the traveler's latest message is in the other supported language.
  - Server literals the traveler sees move to per-language resource bundles resolved from the
    reply language: proposal summaries (`AtlasPlanner`), `DEFER_ITINERARY` and
    `MORE_OPTIONS_LABEL`, move-ambiguity questions (`MoveAmbiguity`), unavailable-tool messages
    (`LookupCapabilities`), and weekday names (`AtlasChat`, `AtlasSnapshot`).
  - The confirmation pattern in `AtlasPlanner` accepts English replies (`yes`, `no`, `confirm`,
    `cancel`).
  - Implementation and English live scenarios belong to AF-71.
- **Reopening trigger:** English live scenarios keep failing on language adherence after prompt
  tuning, which would justify per-language prompt sets.

### Google Places language (`D06`)

- **Decision (`D06`):**
  - `GooglePlacesClientAdapter` sends the account language as `languageCode` on text search,
    nearby search, autocomplete, and details instead of the fixed constant (AF-70).
  - The in-memory details cache key includes the language, so one language never serves another.
  - `place_snapshot` on an activity keeps the name and address captured when it was saved; no
    retranslation on language change.
- **Reopening trigger:** travelers report saved place names in the wrong language as a problem,
  which would justify refreshing display fields from Place Details on read.

## 3. Impact & target contract

- **`api/`:**
  - Flyway migration for `users.preferred_locale`; `AuthUserResponse.preferredLocale`; dedicated
    update endpoint; request-language resolution with `Accept-Language` fallback (AF-64).
    **API contract change.**
  - Places `languageCode` from the account language and a language-aware details cache (AF-70).
  - Atlas reply-language directive, per-language bundles for traveler-facing literals, bilingual
    confirmation parsing, and English live scenarios (AF-71).
- **`web/`:**
  - `shared/i18n/` foundation, typed catalogs, parity test, language selector on sign-in and in
    Settings, and sync with `preferredLocale` (AF-65).
  - Locale-aware formatters, catalogs, and Google Sign-In (AF-66).
  - Catalog extraction and English translation per area: auth, profile, shell, and shared UI
    (AF-67); trips, itinerary, activities, and budget (AF-68); Atlas workspace and cards (AF-69).
  - Bilingual browser check, editorial review against the glossary, and guidelines plus lint
    that block new hard-coded copy (AF-72). AF-65 rewrites the pt-BR-only copy rule in
    `web/docs/guidelines/` together with the foundation.
- **`deploy/`:** None.

## 4. Risks, `UNVERIFIED` & evidence

- **Risk:** traveler-written text (trip titles, custom interests, notes, cost titles) and saved
  `place_snapshot` names stay in their original language inside an English interface. Accepted
  by product rule.
- **Risk:** legacy profiles may store a pt-BR interest label instead of its slug;
  `travelerInterestOption` already matches either, and the translated UI must keep that match.
- **Risk:** Atlas may drift to Portuguese in `en` turns because its instructions are in pt-BR.
  AF-71's English live scenarios are the guard.
- **Evidence:**
  - Interests stored as slugs: `web/src/features/profile/model/profile-options.ts:57-68`,
    `web/src/features/profile/model/traveler-preferences.ts:3-8`,
    `api/src/main/java/com/poente/api/auth/domain/UserProfile.java:78-104`.
  - Corrections read only by the planner:
    `api/src/main/java/com/poente/api/assistant/application/AtlasPrompts.java:43-71`.
  - Fixed Places language:
    `api/src/main/java/com/poente/api/places/infrastructure/client/GooglePlacesClientAdapter.java:48`.
  - Atlas pt-BR literals and parsing:
    `api/src/main/java/com/poente/api/assistant/application/AtlasPlanner.java:781,815`,
    `api/src/main/java/com/poente/api/assistant/application/AtlasChat.java:68,161`,
    `api/src/main/java/com/poente/api/assistant/application/AtlasSnapshot.java:125`.
  - Session user contract: `api/src/main/java/com/poente/api/auth/infrastructure/web/AuthUserResponse.java:8`.
  - Error prose never shown: `web/src/shared/api/error-reader.ts:16`.
  - Google Sign-In locale: `web/src/features/auth/ui/GoogleSignInButton.tsx:64`.
  - i18next TypeScript typing — https://www.i18next.com/overview/typescript (consulted 2026-12-07).
  - Google Places API (New) `languageCode` — https://developers.google.com/maps/documentation/places/web-service/text-search (consulted 2026-12-07).
