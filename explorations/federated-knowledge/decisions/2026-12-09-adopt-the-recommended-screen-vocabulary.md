---
type: Decision
title: "Adopt the recommended screen vocabulary"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "The tables in design/00-spine.md (with ProbeAnswer.NotChecked shown as \"Could not check\")"
  - "\"Cleared\" on screen in place of \"Not blocked\""
  - "\"Taken back\" for a withdrawal, which the import already uses for another act"
recommended: "The tables in design/00-spine.md (with ProbeAnswer.NotChecked shown as \"Could not check\")"
answer: "The tables in design/00-spine.md (with ProbeAnswer.NotChecked shown as \"Could not check\")"
---

# Adopt the recommended screen vocabulary

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same. This is a design decision only, with no account membership or live credential changes.

## Question

Which screen words should the knowledge app use for statuses, answers, probes and withdrawals?

## Answer

Adopt the tables in [design/00-spine.md](../design/00-spine.md#the-states-of-each-record-and-the-words-a-person-reads), including rendering `ProbeAnswer.NotChecked` on screen as "Could not check" so it never collides with the pulse's "Not checked", keeping "Not blocked" on screen, and keeping "Withdrawn" rather than "Taken back".

## Rationale

Avoids vocabulary collisions with the import app ("Taken back") and between the pulse's unreviewed steps ("Not checked") and an unread probe ("Could not check").

## How to reverse

A new decision that changes the `@beep/locale` catalog entries in `packages/knowledge/contract`.
