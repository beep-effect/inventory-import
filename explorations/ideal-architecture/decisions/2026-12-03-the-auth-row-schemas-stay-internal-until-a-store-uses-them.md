---
type: Decision
title: "The auth row schemas stay internal until a store uses them"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 6
([history](../../../goals/drizzle/history/2026-12-03-step-6-access.md)). He was asked by dialog, with the recommended
option first, and chose it.

- Question: "Step 6 adds row schemas for the eight auth tables that had none in access-host/src/internal/authRows.ts.
  Secrets and emails decode as Redacted. Only tests read them today; the store moves in step 13 would use them. Where
  should they live?"
- Answer: "Internal for now (Recommended)": unexported; step 13 gives each a public home when a store first uses it.
- Rejected: "Public modules now".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 6 keeps them in access-host's internal folder;
  step 13 moves each when a store first uses it.
- Reverse: give each its own public module in access-host.
