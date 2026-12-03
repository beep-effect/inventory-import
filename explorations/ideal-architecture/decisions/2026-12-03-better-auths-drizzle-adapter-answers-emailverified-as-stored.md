---
type: Decision
title: "Better Auth's Drizzle adapter answers emailVerified as stored, 0 or 1"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 6
([history](../../../goals/drizzle/history/2026-12-03-step-6-access.md)). He was asked by dialog, with the recommended
option first, and chose it.

- Question: "With Better Auth's Drizzle adapter over our tables as stored, user.emailVerified comes back as 0 or 1
  where today it is false or true, in sign-up, sign-in and getSession. Nothing in the app reads the field, and sign-in
  does not depend on it. What should step 9 do?"
- Answer: "Accept 0 or 1 (Recommended)": recorded; step 9's sign-in proof asserts the value that comes back; the table
  and the rule that a selected row matches its row schema stay.
- Rejected: "Convert in the auth wiring", "A boolean column type" and "Ask me at step 9".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 9.
- Reverse: convert the value in the auth wiring, or give `user.emailVerified` a boolean column type.
