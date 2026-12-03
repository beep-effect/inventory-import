---
type: Decision
title: "the model Worker uses Alchemy's Better Auth Drizzle layer"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). `@alchemy.run/better-auth`, vendored at our pin, has a `./Drizzle` layer that takes a Promise drizzle instance. It is tested on drizzle rc.5. Alchemy's `@alchemy.run/drizzle` package (`Drizzle.Schema`, `Drizzle.D1`) is not vendored and is not taken: its schema resource generates migrations at deploy and dev time with no name and no custom option, and Alchemy's own documents call committing generated migrations the usual route. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how is the Drizzle adapter wired on the model Worker?
- Answer: "Alchemy's Drizzle layer (Recommended)". The model Worker's auth database becomes `@alchemy.run/better-auth/Drizzle` over `drizzle-orm/d1` with our tables and relations. The site Worker wires `drizzleAdapter` itself, as it wires Better Auth today. A slow test on the model Worker proves the layer on rc.6.
- Rationale: the model Worker builds everything else through Alchemy. Rejected: "wire the adapter ourselves on both".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: one helper in `@beep/better-auth` for both Workers.
