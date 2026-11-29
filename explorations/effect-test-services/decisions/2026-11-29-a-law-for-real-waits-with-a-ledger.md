---
type: Decision
title: "A law refuses a real wait in a test and DateTime.nowUnsafe in source, now, with a ledger that only shrinks"
date: 2026-11-29
state: answered
reversal: "Delete the law and its ledger; engineering.md keeps the rule and review holds it."
---

Question: no check refuses a real wait in a test, and the type-check's `globalDate` and `globalTimers` do not see
`Effect.sleep` in a test or `DateTime.nowUnsafe` in source. Should a law hold it, and when?

Answer: a law in `bun run check`, from the goal's first pull request: no `Effect.sleep` or `setTimeout` in a test and
no `DateTime.nowUnsafe` in source, with the files that break it today (31 test files, 7 source reads, research 02)
in a ledger that only shrinks, as commands-only has. vi's fake timers are not refused: the tests that cross the idle
sweep use them (decision "vi's fake timers only for the idle sweep"). "I chose; the agent recommended the same."

Rationale: with only the standard the count went from 28 files to 31. Rejected: the law added after the moves with
no ledger (new waits can be added meanwhile); no law.
