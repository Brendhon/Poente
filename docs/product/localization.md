# Localization — Language Behavior & Editorial Glossary

Poente speaks **Brazilian Portuguese (`pt-BR`)** and **English (`en`)**. This document owns the
product rules for which language each surface uses and the editorial glossary every translation
follows. Library, catalog, and contract choices live in
[the i18n study](../studies/i18n/study.md).

## Supported languages

| Code | Role | Formatting locale |
|---|---|---|
| `pt-BR` | Default language and source catalog; every key exists here first | `pt-BR` |
| `en` | Full translation of every traveler-facing surface | `en-US` (month-first dates, 12-hour times) |

## Language rules

### Resolution order

The active interface language is the first match in:

1. The account's `preferredLocale`, when signed in and set. At sign-in it replaces the device
   choice below.
2. An explicit choice saved on this device (the language selector on the sign-in screen or in
   Settings).
3. The browser's `navigator.languages`: any `en*` tag resolves to `en`.
4. `pt-BR`.

- An account without `preferredLocale` stores the language active at its first sign-in.
- Changing the language in Settings updates `preferredLocale`, so the choice follows the traveler
  across devices. The device choice is only saved when the traveler picks a language explicitly,
  so an untouched device keeps following the browser.
- When no account language is known (anonymous requests), `api/` falls back to the
  `Accept-Language` header, then `pt-BR`.

### Invariants

- **Routes carry no language prefix** (`/trips`, `/settings`). Switching language never changes
  the URL, and shared links open in the recipient's own language.
- **Currency is independent of language.** A trip keeps the currency it was created with; only
  number formatting (separators, symbol position) follows the active language.
- **Stored values are language-neutral codes.** Enumerated profile and trip fields (pace,
  mobility, group composition, budget tier, activity category and status, canonical travel
  interests such as `nature` or `gastronomy`) are stored as codes and labeled by `web/` in the
  active language.
- **Traveler-written text is never translated:** trip titles, notes, custom travel interests,
  traveler names, and cost titles stay as written.
- **API error prose is never shown.** `web/` maps each stable error `code` to copy in the active
  language.

### Atlas

- Atlas replies in the account language by default. When the traveler writes a message in the
  other supported language, the reply follows that message's language.
- Every traveler-facing text Atlas produces follows the same reply language: streamed text,
  `question` and `options` blocks, proposal card summaries, fixed choice labels, and weekday names.
- Confirmation and refusal replies are understood in both languages.
- Atlas's internal instructions stay in a single language; the reply language is an explicit
  directive, so both languages share one tuned prompt set.

### Google Places

- Search, autocomplete, and place details are requested in the account language.
- A place saved on an activity keeps the name and address captured at save time; switching
  language does not rewrite saved places.

### Shared itinerary & calendar

- The public shared itinerary renders in the viewer's resolved language, not the owner's.
- Calendar feeds contain only traveler and place data, so they carry no fixed language.

## Editorial glossary

Use these terms consistently in UI copy, Atlas replies, and docs. **Poente** and **Atlas** are
proper names and never translated.

| pt-BR | en | Notes |
|---|---|---|
| Viagem | Trip | Never *vacation* or *journey* |
| Roteiro | Itinerary | The day-by-day plan of a trip |
| Roteiro compartilhado | Shared itinerary | Public read-only link |
| Dia | Day | |
| Atividade | Activity | |
| Lugar | Place | A Google Places result |
| Destino | Destination | |
| Viajante | Traveler | American spelling, one *l* |
| Viajantes | Travelers | A trip's roster |
| Perfil da viagem | Trip profile | |
| Interesses | Interests | |
| Ritmo: Tranquilo / Equilibrado / Intenso | Pace: Relaxed / Balanced / Intense | |
| Status: Ideia / Cotada / Escolhida / Reservada | Status: Idea / Quoted / Chosen / Booked | Activity lifecycle |
| Orçamento | Budget | |
| Custo | Cost | Cost of one activity |
| Custos gerais | General costs | Trip-level costs (`TripExpense`) outside activities |
| Moeda | Currency | |
| Conversa | Conversation | An Atlas thread |
| Proposta | Proposal | A change Atlas asks the traveler to confirm |
| Confirmar | Confirm | |
| Recusar | Decline | Rejects an Atlas proposal |
| Descartar | Discard | Drops unsaved form changes |
| Ver outras opções | Show other options | |
| Configurações | Settings | |
| Entrar com o Google | Sign in with Google | Rendered by Google Identity Services in the active language |

## English voice

English copy carries the same *Crepúsculo Quente* character as the visual identity: calm,
editorial, and warm, like a well-kept travel journal.

- Write short sentences in the active voice and address the traveler as *you*.
- Use sentence case for titles, buttons, and menu items (`Add activity`, not `Add Activity`).
- Prefer plain verbs on buttons (`Save`, `Confirm`, `Add cost`); no exclamation marks, emoji, or
  marketing superlatives.
- Errors say what happened and what to do next (`We couldn't save this activity. Try again in a
  moment.`); never blame the traveler or expose technical detail.
- Use American spelling and conventions (*traveler*, *canceled*, *color*).
- Translate meaning, not words: rewrite pt-BR idioms naturally instead of mirroring their
  structure.
