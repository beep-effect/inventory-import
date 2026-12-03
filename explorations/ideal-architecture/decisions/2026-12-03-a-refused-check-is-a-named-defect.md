---
type: Decision
title: "a check that refuses a write is a named defect"
date: 2026-12-03
state: answered
---

Refined the same day by
[2026-12-03-a-refused-check-dies-as-the-drivers-d1checkrefused.md](2026-12-03-a-refused-check-dies-as-the-drivers-d1checkrefused.md):
the defect is the driver's own `D1CheckRefused { table, check }`, not an `Invariant`, which `@beep/d1` may not
import. The rest stands.

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Every write is decoded by its schema first, and a check is never stricter than its schema, so a refusal means the two layers disagree. `@effect/sql-d1` reports every D1 failure as one error; a named check shows its name in the message. He was asked by dialog, with the recommended option
first, and chose it.

- Question: when a table's check refuses a write at runtime, what is that failure?
- Answer: "A named defect (Recommended)". The driver reads the check's name from D1's message and dies with an Invariant naming the table and the check. The person sees the "on our side" sentence with a reference. No row content is shown or logged; drizzle's `paramsInErrors` stays off.
- Rationale: right code rules it out, which is where the errors standard allows a defect. Rejected: "a typed refusal with words" (a sentence for each of some 270 checks) and "storage unavailable" (untrue).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: a typed error for a check made stricter than its schema on purpose.
