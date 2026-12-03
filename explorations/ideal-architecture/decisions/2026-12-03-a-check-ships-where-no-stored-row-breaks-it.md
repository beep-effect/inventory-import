---
type: Decision
title: "a check ships only where no stored row breaks it"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Adding a check to a table that holds rows rebuilds it, and the rebuild fails the whole migration if one stored row breaks the rule. He was asked by dialog, with the recommended option
first, and chose it.

- Question: what happens where stored rows would break a new check?
- Answer: "Count first, zero ships (Recommended)". A command counts the rows that break each rule (`WHERE NOT (rule)`) on each stage; production's count is Benjamin's to run. A check ships only where the count is zero everywhere. A rule with rows against it comes to him as one question: the rule, its row count, one example. No stored row is changed.
- Rationale: it keeps his rulings of 2026-12-01 that stored rows read as they are. Rejected: "exempt older rows in the check" (old rows stay unprotected, a date in every check) and "rewrite rows to conform" (stored data changed unseen, rejected for items on 2026-12-01).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: a new decision for one rule, naming what happens to its rows.
