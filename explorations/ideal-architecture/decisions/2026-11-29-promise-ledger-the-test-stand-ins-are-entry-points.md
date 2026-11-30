---
type: Decision
title: "promise-ledger step 8: each platform stand-in in the tests is one listed entry point"
date: 2026-11-29
state: answered
---

The Promise ledger closes with step 8. Ten places in tests were still on it: TabRows' stand-in for the browser's
`navigator.locks` (9, `packages/catalog/web/test/TabRows.test.ts`), and the client Connection test's stand-in for
`fetch` (1, `packages/client/test/Connection.atoms.test.ts`). Each one stands in for a browser API whose shape is a
Promise. [The step 4 decision](2026-11-29-promise-ledger-step-4-press-and-the-stand-ins.md) left them for this step.
The agent asked me how they should come off the ledger so it can be deleted. I chose; the agent recommended the same.

- Options: "One test entry point (Recommended)"; "Mock above the edge"; "Keep a frozen list". Answer: one test entry
  point. Each stand-in is one test-support file, built from Effects, listed in `promiseEntryPoints` beside
  `Locks.browser.ts`: a lock manager and a `fetch`. Like every entry point, it may only run an Effect as a Promise
  and name the Promise type: no `.then`, `new Promise` or `Promise.resolve`. The tests keep testing the app's own Web
  Locks and Http edges against them. The ledger and its reading are then deleted outright.
- Not chosen: mocking the app's own edges (`holdLock`, `Http.request`) instead. No entry point would be added, but
  TabRows would no longer test `Locks.browser.ts` against a lock manager. Also not chosen: keeping a frozen list of
  the two files at their counts. That is the least work, but the law would keep an exception, and the SPEC's "the
  ledger does not exist" would stay unmet.
