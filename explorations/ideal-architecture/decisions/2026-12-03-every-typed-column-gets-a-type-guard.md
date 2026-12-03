---
type: Decision
title: "every typed column gets a type guard in its check"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). SQLite does not type-check a column (`quantityOnHand >= 0` accepts 'abc' and 21.5), and drizzle cannot declare a STRICT table. He was asked by dialog, with the recommended option
first, and chose it.

- Question: does every column also get a type guard?
- Answer: "typeof() in each column's CHECK (Recommended)". Every INTEGER and TEXT column whose schema fixes the type gets `typeof(col)` folded into its one named check. By a first count 269 of 350 columns become checked, against about 45 today. Each is subject to the count-first rule.
- Rationale: it is the nearest thing to STRICT that drizzle-kit can write. Rejected: "domain rules only" and "STRICT by hand" (the snapshot would disagree with the database).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: drop the guards when drizzle can declare STRICT.
