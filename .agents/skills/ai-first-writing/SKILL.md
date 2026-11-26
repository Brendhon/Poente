---
name: ai-first-writing
description: >-
  Defines what documentation files and code comments in Poente may contain — written for the agent
  doing the next task, and what must stay out because it goes stale or adds noise. Use when
  creating or editing AGENTS.md, README.md, guidelines, design notes, or multi-line Javadoc/JSDoc
  blocks, and when asked to document, comment, or clean up documentation.
---

# Poente — AI-First Writing

Every line in a doc or comment is read by an agent on every task that touches the area and must be
maintained whenever the area changes. A line earns its place only if both are true:

1. **An agent doing the next task uses it** — it tells them where something lives, what must not be
   broken, or why the obvious change is wrong.
2. **It survives the next feature unchanged** — it states an invariant, not transient state.

Fail either test and the line is deleted, not polished.

## Never write

| Category | Why it fails | Where it belongs instead |
|---|---|---|
| State and history ("current stage", "delivered", "next up", dates, commit hashes, branch names, "used to be") | Stale on the next task; the agent needs the invariant, not the path to it | Git history, commit body |
| Tool or library versions outside the config file that owns them | Drifts from `pom.xml`, `package.json`, or `Dockerfile` | The config file. One exception: a minimum version pin that prevents a silent failure (stated once with the reason) |
| People or owners | Changes without a code change | Git blame |
| Counts derived from code ("six endpoints", "V13", "at most 3") | Lies the moment the constant or count changes | `{@value #CONST}` in Javadoc, the constant name in TS, or a sentence with no number |
| Lists of files, classes, or ports that glob/grep finds | Drifts on every rename | Name the entry point and naming pattern |
| Meta prose ("this file summarizes...", "do not read all docs") | Tokens spent on nothing | Nothing |
| Duplicated contracts across docs | One copy drifts silently | One canonical file; link from everywhere else |
| Absolute machine paths; paths to `.md` files inside code comments | Break on move or rename | Relative links in docs; symbol names in code |
| Comments narrating code, `@author`, `@since`, boilerplate banners | Restate the diff | Nothing |
| Comments contradicting the code | Actively mislead | Rewrite from source, or flag if unverified |

## Always keep

The **why** that is not visible in the code, written tense-free in one to three lines: the trap, the
ordering requirement, the library quirk, the obvious fix that was tried and fails, or the invariant
no test catches.

When unsure whether a line is a real *why* or stale narration, **keep it and flag it**.

## Contradictions

- Comment vs. code: code wins only after reading the source and citing `file:line`. Otherwise leave
  the comment and mark `UNVERIFIED`.
- Doc vs. doc: flag to the user; do not silently pick one side.
- Anything vs. a passing test asserting old behavior: report it rather than silently altering the
  test.

## One fact, one file

Each fact lives in its canonical file and every other place links to it:
`docs/guidelines/*` (rules) -> `docs/design-notes/*` (why) -> `README.md` (how to run/use) ->
`AGENTS.md` (router + one-line invariants).

When a document changes direction, **rewrite the affected section in place** — never append
amendment paragraphs.

## Shape of an `AGENTS.md`

At most ~80 lines, in English, with no transient state:

- What the repo/module is, in two or three lines, without versions.
- Router: question -> file.
- Invariants, one line each, pointing to the guideline that owns them.
- How to work here: gate command, commit rule, language rule.
- Conflict-resolution order.

## Language

Follow the language table in root `AGENTS.md`:

- `README.md` files: **pt-BR**.
- `AGENTS.md`, `docs/**`, `.agents/**`, code, comments, and commits: **English**.
- User chat, plans, and walkthroughs: **pt-BR**.

## Never touch

Flyway migrations (`api/src/main/resources/db/migration/**` — editing even a comment breaks
checksum validation); OpenAPI strings inside `@Schema`, `@Operation`, `@Tag`, `@DisplayName`;
generated files; `target/`, `dist/`, `node_modules/`, lock files; locale dictionary values;
pragma lines (`eslint-disable`, `@ts-expect-error`, `@ts-ignore`, `prettier-ignore`,
`spotless:off`, `NOSONAR`); shebang `#!` lines; `/// <reference` directives.
