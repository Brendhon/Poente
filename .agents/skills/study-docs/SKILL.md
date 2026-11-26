---
name: study-docs
description: >-
  Structure and editorial rules for lightweight product and architecture studies in Afora
  (docs/studies/<topic>/) before major design or implementation work. Use when exploring
  technical alternatives, comparing tradeoffs, or writing a design proposal before coding.
---

# Afora — Studies & Proposals

A study lives under `docs/studies/<topic>/` (kebab-case English, e.g. `docs/studies/itinerary-sync/`)
and resolves significant product or architectural questions before implementation starts.

Templates live in `./templates/`. Copy them and strip HTML comments before finishing.

## 1. The documents

Each fact lives in **one** file only; sibling files cite it by code (`D01`, `study §3`), never
repeat it.

| File | Answers | Owns | Must not contain | Template |
|---|---|---|---|---|
| `README.md` | Where to start | Context, document table, reading order, open status | Decisions or detailed analysis | `templates/README.md` |
| `study.md` | **Why** | Verified current state, per-decision analysis (restrictions -> viable alternatives -> recommendation), risks, `UNVERIFIED`, source evidence | Final contract or duplicated specs | `templates/study.md` |
| `proposal.md` | **What holds** | Numbered decisions (`D01`, `D02`...), target data/API/UI contracts, delivery phases, open questions | Rejected alternatives (cite `study.md §`) | `templates/proposal.md` |

## 2. Editorial rules

1. **Only viable alternatives in comparison tables.** Technically infeasible options go into a
   **Restriction** paragraph above the table with the reason.
2. **Every decision section in `study.md`** follows:
   - **Restriction** (or states none);
   - **Alternatives table** (`Option | Pros | Cons`) marking the recommended option with ✅;
   - **Recommendation** with rationale and reopening triggers when measurable.
3. **Verified at the source, never presumed.** Every claim about current `api/`, `web/`, or
   `deploy/` behavior cites `file:line` in the evidence section. External docs include the
   consultation date. Anything unconfirmed is marked **`UNVERIFIED`** inline and listed under
   risks.
4. **Rewrite in place.** When direction changes, rewrite the affected section — never append
   "update:" logs.
5. **Stable codes.** Once a decision code (`D01`, `D02`) is cited elsewhere, never renumber it;
   append new codes at the end.
6. **Language:** documents under `docs/studies/` are written in **English**; discussion with the
   user stays in **pt-BR**.

## 3. Workflow

1. Sweep existing guidelines (`AGENTS.md`, `docs/guidelines/`, `docs/design-notes/`) and verify
   relevant code (`contract-first` skill).
2. Present a brief skeleton in chat (which decisions, restrictions, leaning recommendations, and
   `UNVERIFIED` items) and confirm with the user before writing files.
3. Write `study.md` -> `proposal.md` -> `README.md`.

## 4. Gate

- [ ] Built from `./templates/`; HTML comments and `<placeholders>` removed
- [ ] Every decision has Restriction -> viable options table with ✅ -> Recommendation
- [ ] No impossible option inside an alternatives table
- [ ] Current-code claims backed by `file:line`; external docs dated
- [ ] All `UNVERIFIED` items listed explicitly
- [ ] No duplicated facts across `study.md` and `proposal.md`
