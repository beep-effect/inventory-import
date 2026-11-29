---
type: Decision
title: "The goal takes every TestClock row; for TestConsole and TestSchema, the missing tests and only the rewrites that gain something"
date: 2026-11-29
state: answered
reversal: "Add the remaining TestSchema rewrites (class A, research 04) to the goal's PLAN as a last step."
---

Question: how much of the inventory (88 rows) is in the goal `test-services`.

Answer: every TestClock row, since the law's ledger must reach zero. For TestConsole and TestSchema: every missing
test (the round trip of `ItemRow` and `ItemInsert`, `UnitCost`'s refusals, `emit`, the `run=` line CI reads), and a
rewrite of an existing test only where it gains something: generated cases in place of one example, or our own
words checked. About a dozen of the 29 TestSchema rewrites. The rest stay until touched.
"I chose; the agent recommended the same."

Rationale: roughly half the TestSchema rewrites change how a test is written and check nothing new. Rejected: every
row; missing tests only (a hand-written check of money's refusals as true or false would stay).
