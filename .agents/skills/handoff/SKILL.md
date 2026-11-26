---
name: handoff
description: >-
  Generate a self-contained copy-paste prompt to continue the current task in a fresh conversation.
  Use when the user asks for a handoff, summary prompt to open a new chat, or context transfer.
---

# Poente — Fresh Chat Handoff

Write a self-contained prompt that the user can paste directly into a new conversation to continue
from this exact point.

## Required sections

- **Goal** — what is being built or solved and why, in two or three sentences.
- **Done so far** — concrete progress with real relative file paths and commit hashes (if any).
- **Decisions taken and why** — especially choices not obvious from reading the code alone.
- **Still open** — remaining work and every item still marked `UNVERIFIED`.
- **First action** — the exact next concrete step, not a vague direction.

## Rules

- **Self-contained:** no "as we discussed" or references to this chat's history — the new session
  cannot see it.
- **Facts only:** never invent passing checks or status; if something was not run or verified,
  say so plainly.
- **Language:** write the handoff prompt in **pt-BR** (matching the user's conversation language).
- **Output format:** output only the prompt inside a single fenced code block ready to copy, with
  no extra commentary around it.
