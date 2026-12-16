---
type: Decision
title: "A review tab opens at its first card, and the toast's Undo works at once"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Fix both; a tab opens at its first card"
  - "Fix both; each tab keeps its own card"
  - "Fix #1604 only"
  - "Hold both"
recommended: "Fix both; a tab opens at its first card"
answer: "Fix both; a tab opens at its first card"
---

# A review tab opens at its first card, and the toast's Undo works at once

**Question.** Two review-screen bugs, both on `main`: pressing the toast's Undo within about a second of accepting a value does nothing (issue #1604; 22/157 stays), and on a phone, after walking Needs a decision to card 20 of 20, the Cannot import tab opens at card 20 of 21 (row 193, Stainless Bar Stock) instead of its first card (issue #1605). What does a tab open at, and are both fixed?

**Answer.** I chose to fix both, with a tab opening at its first card. The agent recommended the same.

**Rationale.** A tab is a different list; landing in its middle hides its first cards from the person. An Undo that ignores a press looks broken.

**Rejected.** Each tab keeping its own card; fixing Undo only; holding both.

**Reversal.** A new decision that a tab keeps its card; only the queue's position on a tab change moves.
