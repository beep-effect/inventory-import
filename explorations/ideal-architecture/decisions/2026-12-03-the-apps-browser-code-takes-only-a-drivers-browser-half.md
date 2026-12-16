---
type: Decision
title: "the app's browser code takes only a driver's browser half"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts#webDriverEntries
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 3's second review
([history](../../../goals/drizzle/history/2026-12-03-step-3-kind.md)). A web package imports only the browser half of
`@beep/d1` and `@beep/better-auth` (`@beep/better-auth/Client` and `/ClientSchema`), since the rest of them runs on
Drizzle, but the app's browser code was held to nothing of the kind: `@beep/d1/Drizzle` passed in
`apps/inventory/src/web/`. Refusing host imports ([the app imports a host only on its server
side](2026-12-03-the-app-imports-a-host-only-on-its-server-side.md)) does not close it. He was asked by dialog, with the
recommended option first, and chose it.

- Question: "Should the app's browser code get the same limit as a web package on a driver's server half (only
  @beep/better-auth/Client and /ClientSchema from @beep/d1 and @beep/better-auth)?"
- Options: "Yes, same limit (Recommended)" (first list any browser file that imports another driver entry today and
  report it before changing anything). "No, leave to review".
- Answer: "Yes, same limit". The app's browser code is the app outside its server side as the host-imports decision
  names it (`src/server/`, `cli/`, `drizzle.config.ts`, `apps/inventory/test/server/`, all of `apps/model/`).
- Rationale: a driver's server half loads Drizzle, as a host's adapter does, and would ship sqlite-core to the
  browser. Rejected: "No, leave to review".
- Before the law changed, the browser code's imports of the two drivers were listed with `git grep` on 2026-12-03:
  one, `apps/inventory/test/web/session.test.ts`, which imports `@beep/better-auth/ClientSchema`, the browser half
  (two web tests mock `@beep/better-auth/Client`). None imports another entry, so no file was reported and none moved.
- Built in step 3: `BrowserServerHalf` in `laws boundaries` refuses, outside the app's server side (`hostAppPlaces`),
  an entry of `@beep/d1` or `@beep/better-auth` other than `webDriverEntries`, the package's root, a type, a test, a
  `#` alias and a configuration file included, saying where to move the file or which entries to write. The tree
  passed as it was; the Boundaries test that pinned the gap as open now holds it refused.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 3.
- Reverse: drop `BrowserServerHalf`; the browser half then binds a web package only.
