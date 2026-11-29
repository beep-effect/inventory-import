---
type: Decision
title: "A command's printed output is tested at the seams, through TestConsole"
date: 2026-11-29
state: answered
reversal: "Add a Command.runWith test for each remaining leaf command."
---

Question: of 76 commands with a handler, 4 have a test that reads what they print. 61 print through `emit`
(`packages/tooling/tool/cli/src/Report.schema.ts`), whose rules have pure tests of every rendered line; `emit` has
none. Where is printed output tested?

Answer: at the seams. One `TestConsole` test of `emit`, one for each of `check run`, `check affects` with the `run=` line CI reads,
`laws scripts-hook`, `infra` and the root command (the list as corrected the same day by "three commands left out of
the seams"), and one of
`bin.main.ts`'s closing error sentence. The rules keep their pure render tests.
"I chose; the agent recommended the same."

Rationale: `render` already pins every word of 61 commands; the seams are where nothing is checked. Rejected: a
test for each of the 75 leaves (also catches a mis-wired flag, at about 75 tests on temporary trees); leaving it.
