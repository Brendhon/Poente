---
name: orca-ship
description: >-
  Run Poente's ship-task workflow with Orca operational ergonomics: worktree status
  comments, automatic pnpm setup when needed, complexity-based Orca worker fan-out
  with local merge/cleanup, Orca-managed dev terminals, and diff view on hand-back.
  Agent-agnostic wrapper around ship-task.
---

# Orca Ship (wrapper for `ship-task`)

Follow the project's `ship-task` skill strictly and in order, adding this Orca
operational layer around it. Keep `ship-task` unchanged. Implementation workers
use the current session's default agent; the only fixed agent is the Claude
reviewer that `poente-review` dispatches when the session has no native review.

If this session is not running inside Orca (`ORCA_CLI_COMMAND` unset), skip the
Orca steps below and execute `ship-task` normally.

## Worktree status (throughout all steps)

Update the current worktree comment at each milestone using `--worktree current`:
- Step 1–2: `<task>: grounding`
- Step 3–4: `<task>: aguardando aprovação`
- Step 5: `<task>: implementando`
- Step 6: `<task>: em review`
- Step 7: `<task>: validando`
- Step 8: `<task>: pronto p/ commit`

## Step 4 addition — Execution strategy

In the implementation plan presented for approval, classify task complexity and
propose one execution mode:

- **Single agent (default — small/medium):** touches one module (`api/` or `web/`),
  or tightly coupled changes across modules. Implement directly in this worktree.
- **Orca workers via `orchestration` (large, parallelizable):** touches 2+ clearly
  decoupled areas (e.g. `api/` and `web/` with a locked `contract-first` contract)
  with non-overlapping file ownership per worker.
  - Only spawn workers after the user approves the plan.
  - Each worker commits on its local branch (never pushes).
  - Before Step 6, merge worker branches locally into this branch and clean up
    each child worktree + branch via `orca worktree rm --worktree <selector> --delete-branch`.

## Step 5 addition — Environment & dev servers

- Before running builds, tests, or dev servers, if untracked local files
  (`api/.env`, `web/.env.local`) or `node_modules` (root or `web/`) are missing,
  run `pnpm setup`.
- When running the local app (`pnpm dev`, API, or Web), start it in an
  Orca-managed terminal in this worktree (`--worktree current`) so logs stay
  visible and readable by both user and agent.

## Step 6 & Step 7 — Unchanged

- **Step 6 (`poente-review`):** run it as written; it already decides between the
  native review and a read-only Claude worker in this worktree.
- **Step 7 (`browser-check` -> `gate`):** run sequentially per `ship-task`; if
  the local app errors during `browser-check`, inspect logs directly from the
  Orca backend/frontend terminal.

## Step 8 addition — Ready-to-review hand-back

- Update the worktree comment to `<task>: pronto p/ commit`.
- Open changed files in diff view (`orca file open-changed --mode diff`) so the
  user can review before deciding to commit.
