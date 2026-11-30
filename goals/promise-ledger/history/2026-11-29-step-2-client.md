---
type: History
title: "Promise ledger, step 2: packages/client"
description: What step 2 took off the ledger, what it left and why, and what was seen on screen.
from: goals/promise-ledger
---

# Step 2: `packages/client`

**Taken off: 7 places, the ledger from 154 places in 40 files to 147 in 38.**

- `Http.runtime.ts` (1): `request` returns an Effect, not a Promise. It still sends through the browser's own fetch,
  keeps the answer's native body and passes the fetch options on. Nothing is sent until it runs, and interrupting it
  aborts the request. The fetch client is built once by a `ManagedRuntime` whose context the request is given
  (`Effect.provideContext`), since `strictEffectProvide` refuses a Layer provided anywhere but an entry point.
- `Early.browser.ts` (2): an early GET is a forked fiber, and `takeEarly` hands back its `Fiber.join`. The app's
  client (`apps/inventory/src/web/lib/Api.runtime.ts`) takes that Effect as it is: the `Effect.tryPromise` and its
  hand-made transport error are gone.
- The callers of `request` moved with it, each in the same pull request because the type changed under them:
  - The session's read in `packages/access/web/src/Session.atoms.ts`.
  - The test in `packages/client/test/Connection.atoms.test.ts`.
  - Two places in `packages/catalog/web` (step 4's package): `Upload.atoms.ts` (12 to 11, the DELETE sent on
    leaving the page) and `UploadStep.screen.tsx` (5 to 2, "Use the sample file"). The sample's body is read through
    `HttpClientResponse.fromWeb(...).arrayBuffer`, a typed failure, not `response.blob()`.

**Left, with the reason:**

- `ApiRuntime.runtime.ts` (2): `Call<Client>` returns a Promise, and its callers are `packages/catalog/web`'s
  handlers (`void call(...).then(...)`). Its type changes when step 4 rewrites those callers.
- `Connection.atoms.test.ts` (1): the test stands in for the browser's `fetch`, which FetchHttpClient awaits, so its
  stand-in must return a Promise. It goes when step 8 decides how a test may stand in for a platform function.

**Checked:**

- `bunx turbo run check lint test` passes for `@inventory/client`, `@inventory/access-web`, `@inventory/catalog-web`
  and `@inventory/app`: 12 tasks.
- `bun run promises:check` passes.
- `bun run check:changed` passes: 65 tasks.
- On screen, a dev server from this worktree on port 5174 with a fresh local database:
  - The app opened signed in as Dana Whitfield, Example Works (test), Admin. That was the session's read.
  - "Use items_messy.csv" opened the review: "200 rows read · 20 values fixed for you", "Needs a decision 24, Cannot
    import 21 · 155 to import".
  - Reloading `/items` sent `/api/v1/identity/session` and `/api/v1/items/page` once each and showed "0 items".

**Not seen:** the DELETE sent when the page is left mid-upload. A 200-row upload ends before a page can be left in
the middle of it.
