# Atlas — Live Conversation Routine

A repeatable browser pass that drives real conversations against the local API and Gemini, as a
first-time traveler would. Every turn spends real model quota; run it when a change touches Atlas
prompts, the SSE stream, the chat UI, or proposals, not on every browser check. The mocked
counterpart lives in `web/src/features/assistant/pages/AtlasConversations.test.tsx`; keep the two
scripts telling the same story.

## Preconditions

- `pnpm dev` running and `/actuator/health` -> `200`. The API has no hot reload: restart after any
  `api/` change.
- Signed in as the canonical test user ([SKILL.md](SKILL.md#local-test-user-authentication)).
- Start from `/` and reach `/assistant` by clicking. Begin each script with "Nova conversa" from
  the conversation menu, so earlier drafts do not leak in.
- Mode radios are `sr-only`: pick a mode by clicking its label or with Tab + arrow keys, never by
  clicking the radio.
- Click the textarea before typing: focus can stay on the mode picker and swallow the first
  characters.
- Progress labels last only while a turn waits, often under a second in Rápido. Before the first
  send, install one `MutationObserver` (in `evaluate_script`) that appends every short `main p`
  text ending in `…` to a `window` array, and read that array after each turn. A broken observer
  keeps throwing into the console until reload: exclude its errors from A8 by message.

## Scripts

Type the messages verbatim. They carry no year on purpose.

**R1 — trip from scratch (`/assistant`, mode Rápido)**

1. Starter "Quero planejar uma viagem do zero".
2. Answer the question with a choice when one is offered; otherwise type
   "quero ir pra Natal em julho com minha família".
3. "somos 4, 2 crianças, grana curta, um deles tem alergia a camarão".
4. Atlas asks for exact dates before drafting: "de 10 a 17 de julho".
5. When a trip proposal appears: "na verdade somos 5".
6. Confirm the newest proposal; the trip workspace opens with the Atlas panel.

**R2 — itinerary (trip panel of the trip created in R1, mode Caprichado)**

1. "monta um roteiro de 2 dias com praia".
2. Answer any follow-up question with a choice.

## Acceptance criteria

Each criterion is pass/fail; record the evidence column's result.

| #   | Criterion                                                                                       | Evidence                                                                          |
| --- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| A1  | Proposal dates fall on the next July relative to today, never a past one                        | snapshot of the proposal `Início`/`Fim`                                           |
| A2  | The R1 trip proposal shows non-empty Descrição, Viajantes, Grupo, Orçamento, Restrições         | `dt`/`dd` text in `evaluate_script`                                               |
| A3  | After step R1.5, the earlier card shows "Substituída" with no buttons, without a reload         | `wait_for` "Substituída"; a `window` marker set before the send still exists      |
| A4  | At least one progress label other than "Atlas está pensando…" appears before text streams       | `wait_for` on any label from `web/src/features/assistant/model/progress-label.ts` |
| A5  | No literal Markdown markers in replies                                                          | `innerText` of the chat log has no `**` and no line starting with `#`             |
| A6  | No page-level scrollbar in the chat                                                             | `document.documentElement.scrollHeight <= innerHeight`                            |
| A7  | The R2 turn ends without the error alert and the reply ends in a complete sentence or list item | snapshot; no `role="alert"` in the chat                                           |
| A8  | Console has no errors or warnings                                                               | `list_console_messages` with `types: ["error", "warn"]`                           |
| A9  | Mobile: no horizontal overflow and composer reachable                                           | the mobile step of [SKILL.md](SKILL.md#per-screen-verification-pass)              |
| A10 | Accessibility score at least 95 on desktop and mobile                                           | `lighthouse_audit`                                                                |

A failure in A1–A2 or A5 after a prompt change also needs the live scenarios from
`api/docs/guidelines/quality.md`; this routine does not replace them.

## Cleanup

Delete the trip created in R1 from the trip workspace, start a new conversation so the test one is
archived, then sign out.

## Report

The table from [SKILL.md](SKILL.md#report-format) for `/assistant` and the trip panel, then one
line per criterion: `A# — pass | fail (what was seen) | not verified (why)`.
