---
type: Decision
title: "the app imports a host only on its server side"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 3's review
([history](../../../goals/drizzle/history/2026-12-03-step-3-kind.md)). The Drizzle law keeps a host's `.table.ts` and
`.relations.ts` out of the app's browser code, but not the host's other files, which import Drizzle from step 4: the
law reads what each file writes, not what it loads through another file. He was asked by dialog, with the recommended
option first, and chose it.

- Question: should the law refuse every host import from the app's browser code?
- Answer: "Refuse all host imports (Recommended)". The app may import a host only in `src/server/`, `cli/` and
  `drizzle.config.ts`, a type-only import included.
- Rationale: from step 4 every adapter of a host loads Drizzle, so a host import in the browser code ships
  sqlite-core whatever file it names. Rejected: "Tables and relations only" (as built in step 3).
- Not built yet. Before the law changed, the app's files outside those three places that import a host were listed:
  28 on 2026-12-03, none of them browser code. 24 are in `apps/inventory/test/server/`, 3 in `apps/model/src/`
  (`Catalog.host.ts`, `ModelServices.layer.ts`, `SignIn.layer.ts`) and 1 in `apps/model/test/support/signIn.ts`.
  The answer's three places would refuse all 28, and no product code is moved to reach a law, so where else the app
  may import a host is asked of him before the law is built.
- Not covered by this answer: a file of `@beep/d1` or `@beep/better-auth` other than the browser half
  (`@beep/better-auth/Client`, `/ClientSchema`), such as `@beep/d1/Drizzle`, loads Drizzle through another file of
  its own package too. The law keeps it out of a web package, not out of the app's browser code, so refusing host
  imports alone leaves it open; whether the app's browser code is held to the browser half as well is asked of him
  with the places.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), once the places are answered.
- Reverse: keep the law at tables and relations (`TableOutside` in `laws boundaries`).
