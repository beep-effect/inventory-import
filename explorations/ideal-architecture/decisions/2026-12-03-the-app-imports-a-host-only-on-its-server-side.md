---
type: Decision
title: "the app imports a host only on its server side"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts#hostAppPlaces
  - packages/tooling/tool/cli/test/Boundaries.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 3's review
([history](../../../goals/drizzle/history/2026-12-03-step-3-kind.md)). The Drizzle law keeps a host's `.table.ts` and
`.relations.ts` out of the app's browser code, but not the host's other files, which import Drizzle from step 4: the
law reads what each file writes, not what it loads through another file. He was asked by dialog, with the recommended
option first, and chose it.

- Question: should the law refuse every host import from the app's browser code?
- Answer: "Refuse all host imports (Recommended)". The app may import a host only on its server side, a type-only
  import included.
- Rationale: from step 4 every adapter of a host loads Drizzle, so a host import in the browser code ships
  sqlite-core whatever file it names. Rejected: "Tables and relations only" (as built in step 3).

The answer named three places, `src/server/`, `cli/` and `drizzle.config.ts`. Before the law changed, the app's files
outside them that import a host were listed: 28 on 2026-12-03, none of them browser code. 24 are in
`apps/inventory/test/server/`, 3 in `apps/model/src/` (`Catalog.host.ts`, `ModelServices.layer.ts`, `SignIn.layer.ts`)
and 1 in `apps/model/test/support/signIn.ts`. No product code is moved to reach a law, so the places were asked of him
by dialog, with the recommended option first, and he chose it.

- Question: "Where may the app import a host?" (28 app files outside src/server, cli, drizzle.config.ts import a host
  today, none browser code.)
- Options: "Server side, widely (Recommended)": apps/inventory: src/server, cli, drizzle.config.ts and test/server;
  apps/model: anywhere. "Same as the Drizzle places". "Keep tables-only rule".
- Answer: "Server side, widely". The app's server side is its `src/server/`, `cli/` and `drizzle.config.ts`,
  `apps/inventory/test/server/`, and all of `apps/model/`. The rest of the app is its browser code.
- Rejected: "Same as the Drizzle places" (`apps/model/test/support/signIn.ts` would be refused) and "Keep tables-only
  rule" (a host's adapter stays open to the browser code).
- Built in step 3: `hostAppPlaces` in `laws boundaries`, and `HostOutside`, which refuses an entry of a host, a type,
  a test, a `#` alias and a configuration file such as `vite.config.ts` included, outside those places, saying where
  to move the file or which package to reach the context through. The tree passed as it was; a Boundaries test holds
  each allowed place and its refused neighbours. A host's `.table.ts` and `.relations.ts` stay where Drizzle may be
  imported (`TableOutside`), so `apps/model/test/` may import a host but not its tables.
- A file of `@beep/d1` or `@beep/better-auth` other than the browser half, which this answer does not cover, is held
  by [the app's browser code takes only a driver's browser
  half](2026-12-03-the-apps-browser-code-takes-only-a-drivers-browser-half.md).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 3.
- Reverse: drop `hostAppPlaces` and `HostOutside`; the law then keeps the app's browser code from a host's tables
  and relations only (`TableOutside`).
