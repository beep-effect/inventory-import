---
type: Decision
title: "Any link destination may change in a frozen decision"
date: 2026-12-03
state: answered
reversal: "Let a destination change only when the one main holds no longer resolves on the branch."
---

Question: the goal's SPEC says a link's target inside a frozen decision may be repaired. Should the freeze tell a repair (the target `main` holds no longer resolves) from a link pointed at a different document?

Answer: no. Any change of a link's destination passes; the link's words, like every other word of the decision, cannot change. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: a moved file, a renamed heading and a corrected address all pass with no rule to explain, and the diff shows a reviewer the new address. Rejected: only a broken link may change, which refuses a link fixed to a better anchor or an outside address that moved and asks for a new decision each time.

Not settled by this: whether a frozen decision may gain a key. The SPEC's first acceptance check already says it may.

Lands with: [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md), step 1.
