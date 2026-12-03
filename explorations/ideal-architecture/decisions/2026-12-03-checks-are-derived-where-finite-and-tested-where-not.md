---
type: Decision
title: "a check is derived from its schema where the rule is finite, and tested against it where not"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The migrations hold 52 hand-written checks, and some have drifted from their schemas. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how are the Effect Schema and the table's check kept from drifting apart?
- Answer: "Derive finite, test the rest (Recommended)". A finite rule is derived from the schema: a LiteralKit's literals become an `IN` list, an integer, range or length filter becomes a range or `length()` check, an Option becomes a `NULL` branch. A pattern or a rule across columns is written by hand with a property test as its twin, as `ItemChecks.slow.test.ts` does. A law holds that every constrained column has a named check or a ledgered reason. A check is never stricter than its schema.
- Rationale: one source for what can be derived, a test for what cannot. Rejected: "hand-write both, parity test only" and "derive everything" (`GLOB` cannot express most of our patterns).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: hand-write the checks and keep the test.
