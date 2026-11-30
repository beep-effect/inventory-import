---
type: Decision
title: "Move 3: a Redo names what it redoes (catalog-13)"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| Q11's "same rule, from the server" meets a case the stored acts cannot tell apart: after undoing B then A, a Redo of A leaves B offered, while a fresh decision identical to A empties Redo; both are recorded as the same new decision. What does the model do? | A Redo sends the change it puts back and the recorded act keeps it; any decision, a Redo included, empties Redo | "Redo names what it redoes" |

I chose; the agent recommended the same. `DecideRow` and `DecideGroup` take an optional change the act redoes, and the
act the import records keeps it, so `MySteps` reads a redo apart from a fresh decision and today's rule holds exactly:
after a Redo of A, B is still offered; after a fresh decision, Redo is empty. The commands' inputs change, so the lock
is redone once. Found by the catalog-13 lane before it built anything. Rejected: a Redo that empties the rest of Redo,
which loses what today's screen offers. Reverse: a new decision by him.
