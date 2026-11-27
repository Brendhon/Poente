---
name: ask
description: >-
  Answer a question directly in chat without editing, creating, or deleting any files, proposing
  plans, or running gates. Use when the user asks a read-only question, invokes this skill, or
  explicitly wants an explanation grounded in Poente source code without side effects.
---

# Poente — Read-Only Question (`ask`)

Answer in this conversation only.

## Rules

- **Do not edit, create, or delete any file.** Do not write documents, propose implementation
  plans, run validation gates, or modify git state — even if the answer makes an obvious fix look
  tempting, stop at describing it.
- **Read source freely:** when the answer depends on how Poente actually works, read the source
  files and cite `file:line`.
- **Never guess:** if something cannot be proven from source (`api/` wins over `web/` wrappers and
  docs when they disagree), say so plainly instead of speculating.
- **Be direct and answer in pt-BR**, at the depth asked.
