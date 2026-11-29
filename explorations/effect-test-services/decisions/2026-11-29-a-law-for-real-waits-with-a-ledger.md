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
no `DateTime.nowUnsafe` in source, with the files that break it today (34 test files and a fixture, and 11 reads of
`DateTime.nowUnsafe` in 6 source files; research 02 and a search of `main` at `0729900d`) in a ledger that only shrinks, as commands-only has. vi's fake timers are not refused: tests use them where a library reads the
real clock (decision "the law has named exceptions"). "I chose; the agent recommended the same."

Rationale: with only the standard the count went from 28 files to 31. Rejected: the law added after the moves with
no ledger (new waits can be added meanwhile); no law.
