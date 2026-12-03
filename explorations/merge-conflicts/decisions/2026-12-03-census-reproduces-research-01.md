---
type: Decision
title: "The census reproduces research 01, with its two differences named"
date: 2026-12-03
state: answered
reversal: "Untick the item in the goal's SPEC until the counts match exactly."
---

Question: on research 01's commit (`c91cca53`) the census gives every count but two: source and tests 259 (research
01: 253) and merges in bookkeeping only 98 (99). Is the SPEC item "`bun run beep conflicts census` reproduces
research 01's counts" met?

Answer: yes, ticked with the two differences named beside it. They come from the rule that sorts a file into its kind,
which research 01 did not write down, and no rule tried gave 253 and 99 together. "I chose; the agent recommended the
same."

Rationale: the census measures the same merges the same way; what differs is a kind's edge, which the census now
writes in code (`kindOf`). Rejected: leaving the item open until the counts match exactly.
