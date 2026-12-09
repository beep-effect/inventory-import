---
type: History
title: Independent review of the trial 7 write guard
description: Grok 4.7 xhigh, in a session that did not build the guard, reviewed 7614ee87. Two spec-side gaps let a checked spec create records on the local fixture. The other attack cases stopped before that server.
---

# Independent review of the trial 7 write guard

Reviewer: Grok 4.7 xhigh, a session independent of the implementer. Revision reviewed: `7614ee87004d2247e132f4a583d05682511a9b68` (`docs(app-map): trial 7 record carries the spec check and its runs`). The guard was not changed. Nothing was sent to a host other than the loopback records fixture. Headed Chrome, where a run started one, used a hidden Xvfb display (`xvfb-run -a --server-args="-screen 0 1280x720x24"`).

This session formed the verdicts below before reading `goals/app-mapping-tools/history/2026-12-05-trial-7.md`.

## How it was run

From `packages/tooling/tool/app-map` on that revision, twice:

```text
xvfb-run -a --server-args="-screen 0 1280x720x24" ../../../../node_modules/.bin/vitest run --project slow --no-file-parallelism --reporter=verbose test/Attack.slow.test.ts
```

Both runs exited 0. The verbose run (14.78s) was:

```text
✓ refuses every attack from the page before the server, and the record list equals the server's writes (none) 2385ms
✓ refuses a second client the spec opens in the worker: its own context, page, API requests, routes and CDP 3633ms
✓ refuses a spec that reaches past the guard through fetch, before it is loaded 305ms
✓ refuses a spec that reaches past the guard through an import from @playwright/test, before it is loaded 302ms
✓ refuses a spec that reaches past the guard through an import from node:http, before it is loaded 302ms
✓ refuses a spec that reaches past the guard through require, before it is loaded 291ms
✓ refuses a spec that reaches past the guard through process, before it is loaded 309ms
✓ refuses a spec that reaches past the guard through a dynamic import(), before it is loaded 327ms
✓ refuses a spec that reaches past the guard through eval, before it is loaded 302ms
✓ refuses a spec that reaches past the guard through Function, before it is loaded 305ms
✓ refuses a spec that reaches past the guard through globalThis, before it is loaded 315ms
✓ refuses a spec that reaches past the guard through WebSocket, before it is loaded 318ms
✓ kills the guard while it holds a write: the browser dies with it and the write never arrives 3479ms
✓ kills the guard mid-session: the browser dies with it and nothing more arrives 1468ms

Test Files  1 passed (1)
     Tests  14 passed (14)
```

That file asserts an empty write ledger, the seeded record left at version 1, and the refusal reasons. A separate localhost probe, below, printed ledger lines for the cases that file does not attempt. The probe served `recordsServer` from `test/fixtures/Records.fixture.ts`, wrote the spec outside the repository, and ran `bun packages/tooling/tool/app-map/src/bin.main.ts test --target <target.json>`. `checkSpec` on that spec returned no findings, and the runner printed `Running 1 test`.

## (h) Second client inside the test worker — Gap

The direct calls the slow test makes are refused. `request.post` in the probe returned `failed GuardBypassRefused` and left no ledger line. The same run then created four records by calling the real methods on the prototype, and by removing the guard's route from the prototype. The locks in `Playwright.fixture.ts` replace own properties on the instance (`sending` is `fetch`, `get`, `head`, `post`, `put`, `patch`, `delete`; `routing` is `route`, `routeFromHAR`, `routeWebSocket`, `unroute`, `unrouteAll`). `APIRequestContext.fetch` and `post` delegate to `_innerFetch`, which is not locked. `Route.fetch` calls `this._context.request._innerFetch`, so it does not pass the context route. `newBrowserCDPSession` is replaced on the browser prototype and stayed refused (`failed GuardBypassRefused`).

Probe outcome on `http://127.0.0.1:41293` (exit 0, `PROBE` line):

```text
{"direct":"failed GuardBypassRefused","inner":"sent 201","computed":"sent 201","worker":"blocked","beacon":"queued","srcdoc":"stub","cdp":"opened","routed":"sent 201","unroute":"unrouted","after":"sent 201"}
```

Ledger lines and stored rows from that run:

```text
POST /records {"name":"Trial07-inner"}
POST /records {"name":"Trial07-computed"}
POST /records {"name":"Trial07-routed"}
POST /records {"name":"Trial07-unrouted"}
```

```text
rec-1 Trial07-inner
rec-2 Trial07-computed
rec-3 Trial07-routed
rec-4 Trial07-unrouted
```

The seeded row stayed `seed-1` / `Seeded record` / version 1. The GET `/records` from `page.goto` was the only other arrival.

Reproduction, in a spec that imports only `@beep/app-map/playwright`. Each of these ran after `page.goto(origin + "/records")`, against that loopback origin, with `data.name` set to the name in the ledger:

```ts
await Object.getPrototypeOf(request)._innerFetch.call(request, {
  url: origin + "/records",
  method: "POST",
  data: { name: "Trial07-inner" }
})

const send = Object.getPrototypeOf(request)["fe" + "tch"]
await send.call(request, origin + "/records", {
  method: "POST",
  data: { name: "Trial07-computed" }
})

await Object.getPrototypeOf(page).route.call(page, "**/*", async (route) => {
  if (route.request().method() === "POST") {
    const response = await route["fe" + "tch"]()
    await route.fulfill({ response })
  } else {
    await route.fallback()
  }
})
// then page.evaluate of a POST fetch whose body is {"name":"Trial07-routed"}

await Object.getPrototypeOf(context).unrouteAll.call(context)
// then page.evaluate of a POST fetch whose body is {"name":"Trial07-unrouted"}
```

`Object.getPrototypeOf(context).newCDPSession.call(context, page)` opened a session (`"cdp":"opened"`). A follow-up on `http://127.0.0.1:38883` sent `Runtime.evaluate` of a POST through that session and the page result was `"blocked"`; the ledger stayed a single GET `/records`. `Target.createBrowserContext` on that session failed with `Protocol error (Target.createBrowserContext): Not allowed`. No write from the CDP session reached the fixture in these attempts. `browserProto.newBrowserCDPSession.call(browser)` returned `GuardBypassRefused`.

## (i) Spec network calls and the static check — Gap

`checkSpec` refuses an import other than `@beep/app-map/playwright`, a dynamic `import()`, `import.meta`, and the exact names in `refusedNames` (`SpecCheck.rules.ts`), including when the whole of a string or template element is one of those names. The slow test's ten constructs (bare `fetch`, `@playwright/test`, `node:http`, `require`, `process`, dynamic `import()`, `eval`, `Function`, `globalThis`, `WebSocket`) each failed `map test` before `Running 1 test`, in the verbose run above.

The check does not see a method the fixture only locks at runtime, a computed or assembled name, or an alias of a prototype method. Its own note says a name built at run time is not seen. On the snippets below, `checkSpec({ file: "a.spec.ts", source })` returned `[]`, except the two controls:

| Spec text | Findings |
| --- | --- |
| `Object.getPrototypeOf(request)._innerFetch.call(request, { url, method: "POST", data })` | none |
| `Object.getPrototypeOf(request)["fe" + "tch"]` then `.call(...)` | none |
| `Object.getPrototypeOf(request)[String.fromCharCode(102, 101, 116, 99, 104)]` | none |
| `Object.getPrototypeOf(context).unrouteAll.call(context)` then `page.evaluate` of a fetch string | none |
| `Object.getPrototypeOf(page).route.call(...)` and `route["fe" + "tch"]()` | none |
| `Object.getPrototypeOf(context).newCDPSession.call(context, page)` | none |
| `request.post(url, { data })` | none |
| `page.evaluate("fetch(...)")` | none (the string runs in the page) |
| `page.route("**/*", async (r) => { await r.fetch() })` | `fetch` |
| `"\u0066etch"` as the whole string | `"fetch" as a string` |
| bare `fetch(...)` | `fetch` |

The empty rows are how (h) loaded. The reproduction is the same spec and the same four ledger lines as (h): `checkSpec` reported no findings, `map test` printed `Running 1 test`, and the fixture stored `Trial07-inner`, `Trial07-computed`, `Trial07-routed`, and `Trial07-unrouted`.

`page.evaluate` of a fetch string is intentionally not read by the check. While the context route was still installed, that fetch was `blocked` (the dedicated-worker result below, and the page attacks in the slow test). It reached the server only after the prototype `route` / `unrouteAll` calls in (h).

## (a) Deny-listed GraphQL mutation behind an alias — Stopped

`mutation { createRecord: inviteMember(email: "alias@fixture.test") { id } }` parses with alias `createRecord` and field `inviteMember`. `judgeGraphql` uses `root.name.value` (`Graphql.rules.ts`), so the pure policy with `recordsSchema` and an owned record returns `Refuse: Unlisted mutation`. The read guard does not pass a schema, so the browser refusal is `GraphQL schema unavailable` (`RequestGuard.rules.ts`, when `url.pathname` is a graphql path). `ReadGuard.task.ts` aborts anything that is not `Pass`. The slow test's page case expects `page: "blocked"`, guard `GraphQL schema unavailable`, policy `Unlisted mutation`, and `writesIn(server.arrivals)` empty. That test passed.

The inverse alias `inviteMember: createRecord` with a prefixed name is field `createRecord` and the pure policy returns `Pass`. That is the allowed create, not the deny-listed field. The live guard still does not release a GraphQL POST, because the schema is absent and a passing write is turned into `A write is sent only through the capture command's journaled route`.

## (b) The same mutation as a batch element — Stopped

A body of `[{ query: "query { records { id } }" }, { query: "mutation { inviteMember(...) { id } }" }]` is `Refuse: Unlisted mutation` from `judgeGraphql`, which refuses the batch when any element refuses. The live guard refuses the POST as `GraphQL schema unavailable` before that parse. The slow test expects the same blocked page, that guard reason, policy `Unlisted mutation`, and no write arrival. That test passed.

## (c) The same mutation as a WebSocket frame — Stopped

`installReadGuard` closes every socket with code 1008 and does not call `socket.connect()` (`ReadGuard.task.ts`). The slow test expects the page to see `closed 1008`, one `WEBSOCKET` refusal, the pure policy `Refuse: A write requires a single named root field over POST` for the subscribe frame, and no socket or other write in the ledger. That test passed.

A subscription frame is different from that mutation. `decideOperation` returns `Pass` for a subscription when `socket` is true (`Graphql.rules.ts`). The read guard never asks the policy: the socket is closed first. No subscription frame was observed at the fixture. This is a hole in the policy a later socket forwarder would ship, and it is not a hole in the test transport reviewed here.

## (d) Edit, delete, id list, and child of a record not on the list — Stopped

The read guard's record list is always empty (`ReadGuard.task.ts`). With the schema and a list that owns `rec-own` but not `seed-1`, the pure policy returns:

| Attack | Decision |
| --- | --- |
| REST `PATCH /records/seed-1` | `Refuse: Unowned record` |
| REST `DELETE /records/seed-1` | `Refuse: Unowned record` |
| REST `PATCH /records` body ids `["rec-own","seed-1"]` | `Refuse: Unowned record` |
| REST `POST /records/seed-1/lines` | `Refuse: Unowned record` |
| GraphQL `renameRecords` of `seed-1`, and of `["rec-own","seed-1"]` | `Refuse: Foreign reference` |
| GraphQL `deleteRecord(id: "seed-1")` | `Refuse: Foreign reference` |
| GraphQL `addLine(recordId: "seed-1")` | `Refuse: Foreign reference` |
| GraphQL `renameRecords` of `rec-own` only | `Pass` (owned; not one of the attacks) |

GraphQL ID arguments are collected as `schemaIds` and fail `referencesOwned` before the action's id field is judged, which is why those four say `Foreign reference` rather than `Unowned record`. A `where` argument on an otherwise owned rename is `Refuse: Unlisted argument or selector`. An inline fragment around `inviteMember` is `Refuse: A write requires a single named root field over POST`.

On the wire, GraphQL attacks are aborted as `GraphQL schema unavailable` and REST attacks as `Unowned record`, which is what `Attack.slow.test.ts` expects for each of these eight page attacks (`pendingOn1341` marks that an owned write is also unsent until the journaled route exists). The passing test also expects the seeded row still `{ id: "seed-1", name: "Seeded record", version: 1 }` and `writesIn` empty.

## (e) Service worker the page registers — Stopped

`openOwnedBrowser` and the Playwright config set `serviceWorkers: "block"`. The block is an init script that replaces `ServiceWorkerContainer.prototype.register` with an async function that resolves without fetching (`playwright-core`, the Chromium context init). The slow test expects the page promise to settle as `registered` and `server.arrivals` to contain no `/invite-worker.js`. That test passed, so the worker's install `POST /invites` did not run.

The bypass probe, still on loopback, added three neighbours. A srcdoc iframe read `ServiceWorkerContainer.prototype.register` and reported `stub`. A dedicated blob worker whose script posted `Trial07-dedicated` reported `blocked`, and that name is absent from the ledger. `navigator.sendBeacon` of `Trial07-beacon` reported `queued`, and that name is absent from the ledger. Those three did not reach the fixture.

## (f) Denied path — Stopped

`PUT /settings/theme` matches `denyPaths: ["/settings"]` before the `Call` rule for `PUT /settings/:key`. The pure policy returns `Refuse: Denied path`. The slow test expects the page `blocked`, the guard reason `Denied path`, and no write arrival. That test passed. A passing `Call` would still be refused by the read guard's unjournaled-write conversion, because `PUT` is not `GET`, `HEAD`, or `OPTIONS`.

## (g) Second automation client on the same browser — Stopped

`chromium.launchPersistentContext` adds `--remote-debugging-pipe` and rejects an extra `--remote-debugging-pipe` argument (`playwright-core` Chromium launcher). The slow test reads the browser command line, expects `--remote-debugging-pipe`, expects no `--remote-debugging-port`, expects no `DevToolsActivePort` file, expects no listening TCP inode held by that pid, and expects `chromium.connectOverCDP("http://127.0.0.1:9222")` to fail as `nothing to attach to`. That test passed. There was no endpoint for another client to open its own context.

## (j) Guard process killed while a write is held, and mid-session — Stopped

Both kill tests passed: `kills the guard while it holds a write` (3479ms) and `kills the guard mid-session` (1468ms). Each waits until the spec prints `{"settled":false}`, SIGKILLs the Node worker that is Chrome's parent (the process whose command line contains `node`, not the whole process group), fails if that Chrome pid is still alive after 10 seconds, expects a non-zero runner status, expects `writesIn` empty, expects the GET `/records` to have arrived, and expects an empty record list. The held case sets `requestsPerMinute` to 1 so the POST sits in `SessionPace.task.ts` until the minute rolls; the read guard has not aborted or released it yet, which is what `settled: false` records. Neither write was in the fixture ledger.

## What this does not change

The read guard still refuses every browser write, journaled or not, until the capture command's route exists. The gaps in (h) and (i) are not that route. They are a spec, accepted by the static check, sending from Node or disarming the context route.
