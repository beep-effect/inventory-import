---
type: Decision
title: "Reference grade closes at Alchemy's ceiling"
date: 2026-11-30
state: answered
---

Alchemy is a bet Benjamin chose: 19 packages of one commit are kept as files so the code can use blocks of
`@alchemy.run/domain` that exist only on the library's `main`. The rating behind
[reference-grade](../../../goals/reference-grade/SPEC.md) gives dependency risk a 10 only when a published release
replaces `vendor/alchemy`, which is the library's to bring about. Asked by dialog on 2026-11-30. He chose the option the
agent recommended.

- Question: how does the goal close on that measure?
- Answer: "Close at the ceiling (Recommended)". The goal closes with every other measure at 10 and this one at
  what a deliberate bet on a beta allows: a command that says when a published release can replace the pin, and
  the way out written down. The closing note says the measure is below 10 and why. Removing `vendor/alchemy` is a
  goal of its own, opened when that command says a release holds every block the code imports.
- Rejected: keeping the goal open until the packages are no longer kept as files (it could be months). Dropping
  the measure.
- Where: reference-grade's step 12 and its closing note.
- Reverse: none needed; the later goal is opened or not.
