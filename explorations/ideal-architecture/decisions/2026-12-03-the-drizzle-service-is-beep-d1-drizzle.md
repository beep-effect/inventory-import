---
type: Decision
title: "the Drizzle service is @beep/d1/Drizzle"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The record that removed Drizzle named its return as `./Drizzle` on `@beep/d1`. He was asked by dialog, with the recommended option
first, and chose it.

- Question: what is the Drizzle database service called, and where does it live?
- Answer: "@beep/d1/Drizzle (Recommended)". `src/Drizzle.service.ts` in the D1 driver, exported as `./Drizzle`: product-neutral, built from the `D1Client` both Workers already provide, with the statement-to-batch bridge beside it.
- Rationale: it is the way back the 2026-11-18 record named, and a driver may already hold a service. Rejected: `./D1Drizzle` and a new driver `@beep/drizzle`.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move the file to a driver of its own.
