---
type: Decision
title: "The inventories become one goal, test-services, in three lanes, TestClock first"
date: 2026-11-29
state: answered
reversal: "Split the goal's PLAN by lane into three goals; the inventories and decisions stay in this packet."
---

Question: what the exploration becomes, with 31 places found for TestClock, 17 for TestConsole and 40 for TestSchema
(research 02 to 04).

Answer: one goal, `test-services`, with the inventories as its ledger and three lanes. TestClock goes first.
"I chose; the agent recommended the same."

Rationale: `docs/standards/engineering.md` already says anything timed is tested on `TestClock` and that the rule is
not held, and the 2026-11-22 decision removes the `realTime` retries "after TestClock" (ideal-architecture
DECISIONS.md). The other two lanes are smaller and share the brief. Rejected: a goal for TestClock only, with the
other two as a paragraph in the standards (the missing codec and command tests would wait on chance); three goals
(three packets to keep current); inventory only (nothing owns the rows).
