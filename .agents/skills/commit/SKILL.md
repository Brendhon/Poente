---
name: commit
description: >-
  Split and commit the Poente working tree by responsibility using Conventional Commits in English.
  Use ONLY when the user explicitly asks to commit changes. Never pushes unless explicitly asked
  separately.
---

# Poente — Structured Committing

This skill runs **only** on an explicit user request to commit. A request to commit is **not** a
request to push — never push unless asked separately.

## 1. Convention

- **Language:** English (subject and body).
- **Format:** Conventional Commits — `<type>(<scope>): <imperative subject>` (omit scope when
  change spans the whole repository).
- **Valid types:** `feat`, `fix`, `refactor`, `docs`, `test`, `build`, `chore`, `ci`, `style`,
  `perf`. Pick the type the change actually is — do not label everything `feat`.
- **Valid scopes:** `web`, `api`, `deploy`, `docs`, `agents` (or omitted for repo-wide changes).

## 2. Plan the split — one concern per commit

- Separate unrelated responsibilities:
  - preparatory refactor in its own commit before the feature;
  - dependency or build updates as `build`;
  - docs describing only the code change may land with it; unrelated docs are their own `docs`
    commit.
- Order by dependency so every commit builds and passes its targeted checks independently.
- Present the proposed commit list (type, scope, one-line purpose) before executing whenever the
  split is non-trivial or produces multiple commits.

## 3. Build each commit safely

When a single file contains edits for multiple commits, avoid partial manual retyping — back up
the full working tree state to the scratch directory first, build intermediate states cleanly, and
verify nothing is lost against the backup at the end.

For clean per-file splits:

1. Check `git status --porcelain --untracked-files=all` and `git diff --stat`.
2. Stage files by explicit path (`git add <path1> <path2>`) — avoid blind `git add -A` when
   unrelated untracked files exist.
3. Run the relevant targeted checks (`gate` skill) for the staged concern when code changed.
4. Commit with a clear subject and body explaining **why** (problem/requirement, key decision,
   consequence reviewers should notice), not restating the diff.

## 4. Hooks

- Never use `--no-verify` and never disable git hooks.
- If a pre-commit hook fails, fix the root cause and create a fresh commit (do not amend a commit
  that was never created).

## 5. Report

When finished, report in **pt-BR**:

- resulting `git log --oneline` range;
- one-line summary of what each commit contains;
- checks verified;
- any remaining uncommitted files and why;
- explicit confirmation that nothing was pushed.
