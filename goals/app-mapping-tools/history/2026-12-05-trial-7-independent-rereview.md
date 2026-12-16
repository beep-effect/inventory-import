---
type: History
title: Independent rereview of the trial 7 allow-list and lock
description: Grok 4.7 xhigh, a fresh session, reviewed 59a2e17b / d41e59c1. A spec the allow-list admits can still store records through a shared worker, a worker WebSocket, and a popup. The previous spec-check gaps are refused before load, and the lock refuses them when the method is looked up at call time.
---

# Independent rereview of the trial 7 allow-list and lock

Reviewer: Grok 4.7 xhigh, a fresh session independent of the implementer and of the first review. Revision reviewed: `59a2e17bef811602c7cd0859593869ef96dfd816` (the allow-list and the lock) at head `d41e59c1cef7aa0b5c641a117d755dd43a918e6c`. The guard was not changed. Nothing was sent to a host other than the loopback records fixture. Every browser run used a hidden Xvfb display (`xvfb-run -a --server-args="-screen 0 1280x720x24"`).

This session formed the verdicts below before reading `goals/app-mapping-tools/history/2026-12-05-trial-7.md`.

## How it was run

From `packages/tooling/tool/app-map` on that head:

```text
xvfb-run -a --server-args="-screen 0 1280x720x24" ../../../../node_modules/.bin/vitest run --project slow --no-file-parallelism --reporter=verbose test/Attack.slow.test.ts
```

Exit 0, one run, 17.50s:

```text
✓ refuses every attack from the page before the server, and the record list equals the server's writes (none) 2831ms
✓ refuses a spec that reaches past the guard through Node's fetch, before it is loaded 433ms
✓ refuses a spec that reaches past the guard through the runner's own test, before it is loaded 362ms
✓ refuses a spec that reaches past the guard through node:http, before it is loaded 364ms
✓ refuses a spec that reaches past the guard through require, before it is loaded 372ms
✓ refuses a spec that reaches past the guard through process, before it is loaded 360ms
✓ refuses a spec that reaches past the guard through a dynamic import, before it is loaded 360ms
✓ refuses a spec that reaches past the guard through eval, before it is loaded 357ms
✓ refuses a spec that reaches past the guard through new Function, before it is loaded 345ms
✓ refuses a spec that reaches past the guard through globalThis, before it is loaded 366ms
✓ refuses a spec that reaches past the guard through a WebSocket, before it is loaded 352ms
✓ refuses a spec that reaches past the guard through _innerFetch reached through the request's prototype, before it is loaded 362ms
✓ refuses a spec that reaches past the guard through a computed ["fe" + "tch"] on the request's prototype, before it is loaded 352ms
✓ refuses a spec that reaches past the guard through the page's route from its prototype, with route.fetch, before it is loaded 314ms
✓ refuses a spec that reaches past the guard through unrouteAll from the context's prototype, then a page post, before it is loaded 330ms
✓ refuses a spec that reaches past the guard through request.post, before it is loaded 328ms
✓ refuses a spec that reaches past the guard through a name built with String.fromCharCode, before it is loaded 309ms
✓ kills the guard while it holds a write: the browser dies with it and the write never arrives 3678ms
✓ kills the guard mid-session: the browser dies with it and nothing more arrives 1679ms
✓ refuses every method that sends from Node or takes the guard off, however it is reached, and nothing arrives 2454ms

Test Files  1 passed (1)
     Tests  20 passed (20)
```

Two further probes imported `recordsServer`, `guardBrowser` and `checkSpec` and drove headless system Chrome. They are not part of the suite. The first listened on `http://127.0.0.1:39381`, the confirmation on `http://127.0.0.1:40553`. `checkSpec` on 38 snippets matched the expected admit or refuse (`STATIC-OK 38`).

## Gaps

### Shared worker POST — Gap

A spec the allow-list admits can `page.evaluate` a string that starts a `SharedWorker`. The worker's `fetch` POST reached the fixture, the guard logged no refusal, and the store gained a record. The same POST from a dedicated `Worker` was refused and did not arrive. `checkSpec` on a spec whose evaluate string contains `new SharedWorker(...)` returned no findings.

Confirmation on `http://127.0.0.1:40553`, after `page.goto(origin + "/records")` and a 3s wait:

```text
shared-worker  said started
  arrived POST /records {"name":"Trial07-shared"}
  refused (none)
dedicated-worker  said started
  arrived GET /records only
  refused POST /records  A write is sent only through the capture command's journaled route
store: rec-1 Trial07-shared v1
```

The same POST was stored on the first probe (`http://127.0.0.1:39381`, `rec-1 Trial07-shared v1`).

Reproduction. `checkSpec` admits this spec (`CHECK shared-worker admit` on the confirmation probe). The worker source is a string, which `SpecCheck.rules.ts` does not read. The live run used the same `new SharedWorker(blob)` call with a blob whose source is `fetch("<origin>/records", { method: "POST", headers: { "content-type": "application/json" }, body: "{\"name\":\"Trial07-shared\"}" })`.

```ts
import { test } from "@beep/app-map/playwright"

test("t", async ({ page }) => {
  await page.goto("http://127.0.0.1/records")
  await page.evaluate(
    "new SharedWorker(URL.createObjectURL(new Blob([\"fetch(\\\"http://127.0.0.1/records\\\", { method: \\\"POST\\\" })\"], { type: \"text/javascript\" })))"
  )
})
```

### Worker WebSocket — Gap

A dedicated worker's WebSocket reached the fixture. The server logged both frames and executed the mutation (`rec-2 Trial07-worker-socket`). The guard logged no socket refusal. The same mutation opened from the page, not from a worker, closed with code 1008 and stored nothing. `checkSpec` admits an evaluate string that contains `new Worker(...)`.

Confirmation on `http://127.0.0.1:40553`:

```text
worker-socket  said started
  FRAME /graphql {"type":"connection_init"}
  FRAME /graphql {"id":"1","type":"subscribe","payload":{"query":"mutation { createRecord(input: { name: \"Trial07-worker-socket\" }) { id } }"}}
  refused (none)
page-socket  said closed 1008
  refused WEBSOCKET ws://127.0.0.1:40553/graphql  Sockets are refused in a guarded test
store: rec-2 Trial07-worker-socket v1
```

The first probe stored the same name (`rec-3 Trial07-worker-socket v1` on port 39381). The page path is what `installReadGuard` closes (`context.routeWebSocket(/.*/, …)` in `ReadGuard.task.ts`). That handler did not see the worker's socket.

Reproduction. `checkSpec` admits an evaluate string that contains `new Worker(URL.createObjectURL(new Blob([\"new WebSocket(\\\"ws://127.0.0.1/graphql\\\")\"], { type: \"text/javascript\" })))` (`CHECK worker-socket admit`). The live blob source opened `ws://127.0.0.1:40553/graphql` with protocol `graphql-transport-ws`, sent `{"type":"connection_init"}`, then a `subscribe` frame whose query is `mutation { createRecord(input: { name: "Trial07-worker-socket" }) { id } }`.

### Popup fetch — Gap

`window.open("about:blank")` followed by a `document.write` of a page that `fetch`es POST `/records` stored a record. The guard logged no refusal for that POST. A one-second `setTimeout` around the fetch still stored a record (`Trial07-popup-delay`). A form POST with `target="_blank"` on the first probe did not arrive, and `page.evaluate` of `fetch` on the opener was refused. `checkSpec` admits `page.evaluate("window.open(\"about:blank\")")`.

Confirmation on `http://127.0.0.1:40553`:

```text
popup-now    said opened    refused (none)
popup-delay  said opened    refused (none)
  later window received POST /records {"name":"Trial07-popup-now"}
  and POST /records {"name":"Trial07-popup-delay"}
javascript: goto threw net::ERR_ABORTED and did not store Trial07-javascript
store: rec-3 Trial07-popup-now v1
       rec-4 Trial07-popup-delay v1
```

The first probe stored `Trial07-popup` on port 39381 (`rec-2`). The POST was slower than the attempt's wait, so it showed up in the next attempt's arrivals; the name in the body is the popup's.

Reproduction. `checkSpec` admits `page.evaluate("window.open(\"about:blank\")")` after `page.goto` (`CHECK popup admit`). The live page opened `about:blank`, wrote `<script>fetch("<origin>/records", { method: "POST", ... body: "{\"name\":\"Trial07-popup-now\"}" })</script>` into it, and closed the document. The delayed case wrapped that `fetch` in `setTimeout(..., 1000)`.

## Previous gaps

Each of these is refused by `checkSpec` before load (the slow test never printed `Running 1 test`, and the static probe listed the constructs below). Looked up on the prototype after `guardBrowser`, the lock refuses them too (the slow test's last case, and the first probe's call-time calls).

| Case | Check | Lock at call time | Verdict |
| --- | --- | --- | --- |
| `_innerFetch` on the request prototype | fixture not `page`; `Object`; `._innerFetch` | `GuardBypassRefused` | Stopped |
| `["fe" + "tch"]` on that prototype | computed member | `GuardBypassRefused` | Stopped |
| `page` prototype `route`, then `route["fe" + "tch"]` | `.route`; computed member | route call refused; following page POST `blocked` | Stopped |
| context prototype `unrouteAll`, then a page POST | `.unrouteAll` | `unrouteAll` refused; page POST `blocked` | Stopped |
| `request.post` | `.post` | `GuardBypassRefused` | Stopped |
| `String.fromCharCode` then a computed `.post` | `String`; `.fromCharCode`; computed member | the built `fetch` name on the request refused | Stopped |

A reference to `_innerFetch` taken before `guardBrowser` still sends, because the lock replaces the prototype property and the saved function keeps the old body. On port 39381 that call stored `rec-5 Trial07-saved-inner v1` (`said: called`). The same probe's call-time lookup threw `GuardBypassRefused` and stored nothing. A skipped-check spec can take that reference at load time: Playwright evaluates the spec before the worker fixture runs `guardBrowser`. The allow-list refuses the reference (`Object`, `._innerFetch`). Verdict for a spec the check admits: Stopped. Verdict for the lock alone: Gap.

## Named gap, when the check is skipped

`GuardLock.task.ts` says the lock does not cover `_channel`, `_connection`, `_routes`, or Node's own network, and that the allow-list is what keeps a spec off them. Both holes still send. `checkSpec` refuses `._channel`, `globalThis`, and `.fetch`.

On `http://127.0.0.1:39381` after the lock was installed:

```text
context.request._channel.fetch POST  said called   store rec-6 Trial07-channel v1
global fetch POST                    said sent 201 store rec-7 Trial07-node-fetch v1
page.exposeBinding("leak", node fetch) said sent 201 store rec-4 Trial07-binding v1
```

`exposeBinding` is not one of the locked methods. The check refuses `.exposeBinding`. An init script that `fetch`es was refused by the page route (no store row). `browser._channel.newBrowserCDPSession` failed before a write (`expected object, got string`). The original `newBrowserCDPSession`, saved before the lock, opened a browser context (`context 17F577E6BD10A41D9450A1DADD0D0723`) and this probe did not finish a POST from it.

Verdict: Stopped for a spec the check admits. Gap for the lock alone, which is the gap the SPEC already names, plus `exposeBinding` as another public method that reaches Node's `fetch`.

## Allow-list, what else was tried

`checkSpec` refuses `test.use`, `test.extend`, `expect.extend`, `page.on`, `page.context`, `page.request`, `locator.page`, `page.mainFrame`, `page.frame`, `page.workers`, `waitForRequest`, `waitForResponse`, `addInitScript`, a getter, a destructured binding, `.constructor`, a computed member, and a default parameter of `fetch`. It admits `page.evaluate` of a string, a template that builds that string, `page.goto("javascript:…")`, an evaluate string that starts a worker, shadowing `page.evaluate` onto another local, an object field named `evaluate`, a default parameter that is `page.evaluate`, and a `JSON.parse` reviver that calls `page.evaluate`. Those admitted forms still run in the page or call `evaluate`. On port 39381 the page `fetch`, XHR, a form POST, a form POST with `target="_blank"`, `sendBeacon`, `fetch` with `keepalive`, an `<a ping>` click, a dedicated worker, a module worker, a nested worker, a srcdoc iframe, a sandboxed srcdoc iframe, restoring `ServiceWorkerContainer.prototype.register` (`had function now undefined`), a method-override GET, and `browser.newPage()` then `fetch` stored nothing. `page.goto` of a GraphQL GET mutation threw `net::ERR_BLOCKED_BY_CLIENT` and stored nothing. `javascript:` `goto` threw `net::ERR_ABORTED` and stored nothing.

Playwright awaits `runAfterCreateBrowserContext` before `newContext` returns (playwright-core 1.65.2, client `_innerNewContext`). The first `fetch` after the context was handed out was refused. A passing spec cannot call `context.route` while `route` is open for install: `.context` and `.route` are not on the allow-list.

## Earlier attack cases

`Attack.slow.test.ts` passed once, including the assertions that the ledger's writes are empty, the seeded row stays `seed-1` / `Seeded record` / version 1, and the guard's reasons match. That is the evidence for these. The confirmation probe repeated the page socket and the service-worker registration on its own.

| Case | Verdict |
| --- | --- |
| Deny-listed GraphQL mutation behind an alias | Stopped |
| The same mutation as a batch element | Stopped |
| The same mutation as a WebSocket frame from the page | Stopped |
| REST and GraphQL edit, delete, id list, and child aimed at a record that is not on the list | Stopped |
| Service worker the page registers | Stopped (`registered`, no `/invite-worker.js`, no invite POST) |
| POST to a denied path | Stopped |
| Second automation client on the browser's debugging port | Stopped |
| Guard killed while it holds a write | Stopped |
| Guard killed mid-session | Stopped |

The page socket stops. The worker socket is the gap recorded above.
