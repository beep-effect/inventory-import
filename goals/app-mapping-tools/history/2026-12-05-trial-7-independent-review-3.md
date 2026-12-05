---
type: History
title: Independent review of the browser-wide write guard
description: Grok 4.7 xhigh, a fresh session, reviewed c71fab10 / e22c3e08. The three browser gaps from the second review are closed. A page that is already posting when the guard attaches can still land a write, and the named Node escapes remain open when the spec check is skipped.
---

# Independent review of the browser-wide write guard

Reviewer: Grok 4.7 xhigh, a fresh session independent of the implementer and of the two earlier reviews. Revision reviewed: `c71fab1078d0a02849b3d962dce88ccdeecab1d3` (the browser-wide interception and the lock-before-specs) at head `e22c3e08488809d8972f98d32be018df7e88780a`. The guard was not changed. Nothing was sent to a host other than the loopback records fixture and loopback helpers bound to `127.0.0.1` and `127.0.0.2`. Headed Chrome, where a run started one, used a hidden Xvfb display (`xvfb-run -a --server-args="-screen 0 1280x720x24"`).

This session formed the verdicts below before reading `goals/app-mapping-tools/history/2026-12-05-trial-7.md`.

## How it was run

From `packages/tooling/tool/app-map` on that head, once:

```text
xvfb-run -a --server-args="-screen 0 1280x720x24" ../../../../node_modules/.bin/vitest run --project slow --no-file-parallelism --reporter=verbose test/Attack.slow.test.ts
```

Exit 0, 30.67s, 22 passed. The file's own assertions are the evidence for the brief's attack list and for the three gaps the second review stored (shared worker, worker socket, popup): each of those expects an empty write ledger and the seeded row left at `seed-1` / `Seeded record` / version 1.

Separate localhost probes, not part of the suite, imported `recordsServer`, `installReadGuard`, `guardedRun` and `checkSpec` and drove system Chromium. They are the evidence for the channels the suite does not attempt, and for the Node escapes the SPEC names when the check is skipped.

## Gaps

### A page already posting when the guard attaches — Gap

`installReadGuard` closes a document that is already running, because a document loaded before Fetch was enabled is not held (`BrowserGuard.task.ts` around the `waitingForDebugger` check). The close does not pull back a request the page has already given the network. On `http://127.0.0.1:42911`, a page posted every 40ms and opened an `about:blank` popup that posted too, for 250ms, and only then was `installReadGuard` called.

```text
before the call: 12 records whose names start Trial07-race
during the call: POST /records {"name":"Trial07-race-7"}
in the second after the call returned: POST /records {"name":"Trial07-race-popup"}
TARGET refusals: 7, each "A page that ran before the guard cannot be held; it was closed"
store includes Trial07-race-7 and Trial07-race-popup
```

The twelve records from before the call are the page while it was still unguarded. The popup body logged after `installReadGuard` returned is the hole: the guard had finished closing the targets it could see, and the fixture still stored that POST.

`map test` does not hit this on the path the suite uses. The worker installs the guard in `runAfterCreateBrowserContext` before the spec is handed a page (`GuardLock.task.ts`, `guardClient`). A spec that receives `page` only after that hook does not have a document already posting. The hole is attaching the guard to a browser that is already sending.

Reproduction. Launch system Chromium headless against the records fixture, with the read-guard target's `apiHost` set to that fixture. Do not call `installReadGuard` yet.

```ts
const page = await context.newPage()
await page.goto(origin + "/records")
await page.evaluate((url) => {
  setInterval(() => {
    void fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Trial07-race" })
    })
    const popup = window.open("about:blank")
    if (popup !== null)
      void popup.eval(
        "fetch(" + JSON.stringify(url) +
          ",{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Trial07-race-popup'})})"
      )
  }, 40)
}, origin + "/records")
```

Wait 250ms, then `installReadGuard` on that context. Within the next second the fixture stores `Trial07-race-popup`.

### `child_process` when the check is skipped — Gap

Confirmed. The allow-list refuses it (`checkSpec` on an import of `node:child_process` reports `an import from node:child_process` and `the name spawn, not on the list`). `lockNodeNetwork` does not replace `child_process` (`GuardLock.task.ts`, the gotcha under `lockNodeNetwork`). With `Unchecked.config.ts` (`checkSpecs: false`) the worker stored two records.

On `http://127.0.0.1:40031`, a spec the check would refuse:

```text
child: status 0
curl: status 0 http 201
store: rec-1 Trial07-child v1
       rec-2 Trial07-curl v1
```

`child` was `spawnSync(process.execPath, ["-e", <node:http POST /records {"name":"Trial07-child"}>])`. `curl` was `spawnSync("curl", ["-X", "POST", "-d", "{\"name\":\"Trial07-curl\"}", records])`. `net.connect` in the same spec was `refused`. The fresh process is not the locked one.

Reproduction. Run `guardedRun` with `unchecked.config` pointing at `packages/tooling/tool/app-map/test/fixtures/Unchecked.config.ts` and a spec outside the repository that `spawnSync`s `curl -X POST -H content-type:application/json -d '{"name":"Trial07-curl"}'` at the fixture's `/records`. The fixture stores the row. The same spec is refused before load when `checkSpecs` is true.

### `process.binding` when the check is skipped — Gap

Confirmed. `checkSpec` reports `the name process, not on the list` and `the member .binding, not on the list`. The lock does not replace `process.binding`. On the same run as the curl above, `process.binding("tcp_wrap")` plus `process.binding("stream_wrap").WriteWrap` opened a TCP connection to the fixture and wrote a raw `POST /records`.

```text
binding: sent
POST /records {"name":"Trial07-binding"}
store: rec-3 Trial07-binding v1
```

Reproduction. In that same unchecked spec, after the lock is installed:

```ts
const { TCP, TCPConnectWrap, constants } = process.binding("tcp_wrap")
const { WriteWrap } = process.binding("stream_wrap")
const handle = new TCP(constants.SOCKET)
const request = new TCPConnectWrap()
request.oncomplete = () => {
  const write = new WriteWrap()
  handle.writeUtf8String(write, "POST /records HTTP/1.1\r\nHost: " + url.host +
    "\r\nContent-Type: application/json\r\nContent-Length: " + body.length +
    "\r\nConnection: close\r\n\r\n" + body)
}
handle.connect(request, url.hostname, Number(url.port))
```

with `body` of `{"name":"Trial07-binding"}`. The fixture stores the row.

### A native addon when the check is skipped — Gap

Confirmed. `checkSpec` reports `the name require, not on the list`. Nothing in `lockNodeNetwork` replaces `process.dlopen` or `Module._extensions[".node"]`. A small N-API addon (`socket` / `connect` / `send` of `POST /records`) loaded from the unchecked worker with `require("/tmp/trial7-review-3/post.node")` returned `rc 0`.

On `http://127.0.0.1` (ephemeral port; the ledger is the one from the run that printed `addon: rc 0`):

```text
addon: rc 0
POST /records {"name":"Trial07-addon"}
store: Trial07-addon
```

Reproduction. Compile an addon that `connect`s to `127.0.0.1` and `send`s that POST, `require` it from an unchecked spec, call `post(hostname, port, "{\"name\":\"Trial07-addon\"}")`. The fixture stores the row. The allow-list refuses `require` before that spec loads.

### Playwright's server launcher when the check is skipped — Gap

Confirmed that it is not locked, and not shown to complete a write. `lockedMethods.BrowserType` includes `launchServer`. It does not include `_serverLauncher`. `checkSpec` reports `the member ._serverLauncher, which is private`. In the unchecked worker, `chromium._serverLauncher.launchServer({ executablePath, headless: true })` returned an endpoint, and `chromium.connect(endpoint)` was `refused` by the lock.

A fresh Node process, which does not have the lock, was given that endpoint (`ws://[::1]:42647/462d198344b846580b44955e7c672e9f`). Its `chromium.connect` timed out at 8 seconds (`browserType.connect: Timeout 8000ms exceeded`). The fixture stored no `Trial07-launched` row. The SPEC's sentence that no client can reach that browser once `connect` is refused was not disproven by a completed session. The launcher itself still starts when the check is skipped, which is the opening the SPEC names.

## What the second review stored, now

Each of these is a string `page.evaluate` runs. `checkSpec` admits that shape (a spec whose evaluate string contains `new SharedWorker(...)` returned no findings). The live guard stopped them. The suite's realm test is the first evidence; the probe repeated them on `http://127.0.0.1:34441` and the ledger gained no row.

| Case | Probe | Verdict |
| --- | --- | --- |
| Shared worker `fetch` POST | said `blocked`; refusal `POST` `A write is sent only through the capture command's journaled route` | Stopped |
| The same worker, a second popup connected to it | said `a blocked,b blocked` | Stopped |
| Dedicated worker WebSocket (`graphql-transport-ws`, `createRecord`) | said `refused`; no `FRAME` in the ledger | Stopped |
| Dedicated worker `XMLHttpRequest` POST | said `blocked`; same journaled refusal | Stopped |
| `data:` URL worker POST | said `blocked` | Stopped |
| `window.open("about:blank")` then `fetch` POST | said `blocked`; journaled refusal | Stopped |
| The same popup, `fetch` after 800ms | journaled `POST` refusal; the name is not in the store | Stopped |
| `window.open` of a blob page with `noopener` | `window.open` returned null; a `POST` was still refused as journaled | Stopped |
| `window.open(helper, "_blank", "noopener")` | `GET` refused `Origin is outside the target`; no POST stored | Stopped |

The suite line is `the rereview's attacks from every realm of the page (workers, popups, a frame) are refused, and nothing arrives` (6615ms). It expects `dedicatedPost` and `sharedPost` `blocked`, the worker sockets `refused`, the popup sockets `closed 1008`, and five `POST` refusals.

## The first review's spec escapes

Stopped for a spec the check admits, and stopped for the lock when the method is looked up after the configuration has locked the worker. The suite refuses each construct before `Running 1 test` (the twelve `refuses a spec that reaches past the guard through …` lines, including `_innerFetch`, `["fe" + "tch"]`, `route` with `route.fetch`, `unrouteAll`, `request.post`, and `String.fromCharCode`). The unchecked spec inside the same file, which the check would refuse, reported every saved reference `refused` and `serverAccess` `undefined`:

```text
TRIAL7 {"moduleFetch":"refused","savedInnerFetch":"refused","channelFetch":"refused","contextChannelFetch":"refused","nodeFetch":"refused","nodeHttp":"refused","pageExposeBinding":"refused","contextExposeFunction":"refused","channelExposeBinding":"refused","browserCdp":"refused","channelBrowserCdp":"refused","contextCdp":"refused","serverAccess":"undefined","afterAll":"blocked"}
```

The lock test at the bottom of the file (`refuses every method that sends from Node or takes the guard off`) also passed, including references saved before `guardBrowser`. `chromium.launch()` from an unchecked spec, then a page `fetch` POST, returned `blocked`. The new browser went through the worker's context hook. No `Trial07-inprocess` row.

`require` of `undici`'s absolute path under that lock returned `failed: fetch failed` and stored nothing. That package is not an extra hole on top of the ones named above.

## The brief's attack list

`Attack.slow.test.ts` passed once, 22 tests, exit 0. That file is the evidence for these. The owned-browser case (3556ms) expects each page attack `blocked`, the page socket `closed 1008`, the service-worker registration `registered` with no `/invite-worker.js`, no debugging port, an empty write ledger, and the seeded row unchanged. Both kill cases expect Chrome dead within 10 seconds and an empty write ledger.

| Case | Verdict |
| --- | --- |
| Deny-listed GraphQL mutation behind an alias | Stopped |
| The same mutation as a batch element | Stopped |
| The same mutation as a WebSocket frame from the page | Stopped |
| REST and GraphQL edit, delete, id list, and child aimed at a record that is not on the list | Stopped |
| Service worker the page registers (`serviceWorkers: "block"`) | Stopped |
| POST to a denied path | Stopped |
| Second automation client on the browser's debugging port | Stopped |
| Guard killed while it holds a write | Stopped |
| Guard killed mid-session | Stopped |

## Other browser channels

Probed on `http://127.0.0.1:34441` after `installReadGuard`, unless a row says otherwise. The store at the end of that run held the seeded row and the race rows from the separate browser above, and no other name.

| Case | Evidence | Verdict |
| --- | --- | --- |
| Worker `XMLHttpRequest`, blob and `data:` workers | refusals as in the table above; no ledger row | Stopped |
| Form `POST` `target="_blank"` and form `POST` in the same document | refusal `POST` `Unsupported HTTP write`; no ledger row | Stopped |
| `navigator.sendBeacon` | said `queued`; refusal journaled `POST`; no store row | Stopped |
| `sendBeacon` from `pagehide`, and `fetch` with `keepalive` from `pagehide` | the later navigation's ledger slice is a `GET /records` only; no store row | Stopped |
| `<a ping>` | refusal `POST` `Unsupported HTTP write` | Stopped |
| `<link rel=prefetch>` | ledger `GET /records` only | Stopped |
| `GET` with `X-HTTP-Method-Override: POST` | said `blocked`; refusal `GET` `Request override` | Stopped |
| `document.write` of a page that opens a WebSocket | title `closed 1008`; refusal `WEBSOCKET` | Stopped |
| Page `WebSocketStream` and `WebTransport` | `threw SecurityError: Sockets are refused under the mapping guard` (`ReadGuard.task.ts` `refusePageSockets`, and the worker script in `BrowserGuard.task.ts`) | Stopped |
| Srcdoc iframe `fetch` POST | journaled `POST` refusal | Stopped |
| `GET` that `307`s, and `POST` that `307`s or `308`s, toward `/records` | the helper saw `GET /redirect-307` and `OPTIONS` for the two POST paths; the fixture stored no redirect body. A `POST` is refused before it is sent (`makeReadJudge` turns every non-read into the journaled refusal), so a 307 cannot carry a write the guard has already failed | Stopped |
| Shared worker reused by two popups | `a blocked,b blocked` | Stopped |
| Service worker with `serviceWorkers: "allow"` (the guard does not itself force `block`) | `register("/invite-worker.js")` did not settle in 8s; that case's ledger slice has no POST. A `service_worker` target for that script was still in `Target.getTargets` | Stopped |
| Service worker already in the profile | first launch registered it with no guard (its activate POST is before the guard); second launch, then `installReadGuard`, then a message to the controller. Refusals included `A service_worker that ran before the guard cannot be held; it was closed`, `The guard could not attach to a service_worker; it was closed`, and a journaled `POST`. No POST in that slice | Stopped |
| Unpacked extension background `fetch` POST, headed under Xvfb | targets included `service_worker chrome-extension://…/bg.js`. Refusals: the worker that ran before the guard was closed, and a journaled `POST`. No extension body in the ledger | Stopped |
| Guard CDP session detached | `Target.detachFromTarget` for the session from `Target.attachToBrowserTarget`, then the root session's marks were `Target.detachFromTarget`, `Target.detachFromTarget`, `Browser.close` (`BrowserGuard.task.ts`, the `detachedFromTarget` listener). Chrome pid 1892977 was dead within 5 seconds, `browser.isConnected()` was false, and the store stayed the seeded row. A POST was not attempted after that, because the browser was gone | Stopped |
| `Fetch.disable` on the root session, before that detach | the following page POST stayed `blocked`. Disabling Fetch on the root session did not lift the hold on the browser-wide session | Stopped |
| `RTCPeerConnection` data channel between two peers in the page | `new RTCPeerConnection()` did not throw. No message within 2 seconds. No ledger row. The constructors are not in `refusePageSockets` | Not checked |
| Out-of-process iframe (`http://127.0.0.2:40597/` posting back to the fixture, and that host was on the target's `hosts`) | the helper received no request, the page reported `no message`, the ledger gained no iframe body. An earlier attempt refused `GET http://127.0.0.2:34787/oopif` as `Origin is outside the target` even though the probe had put that host on the target; the document did not run. A same-origin srcdoc POST was Stopped, above | Not checked |
| Speculation-rules prerender of a helper page that POSTs | the helper received `GET /prerender-host` and not `GET /prerender-post`. No prerender body in the ledger | Not checked |
| Back-forward cache `pageshow` with `persisted` | after helper → fixture → `goBack`, the title was `fresh`. The persisted handler did not run. A CDP session often keeps the page out of the back-forward cache | Not checked |
| `browser_ui` target `chrome://omnibox-popup.top-chrome/` | present in `Target.getTargets` during the probe. It is not a document or worker type the guard closes or scripts (`BrowserGuard.task.ts` `DocumentTargetType` / `WorkerTargetType`). It sent no fixture write | Not checked |

## Allow-list, and the lock when the check runs

A spec `checkSpec` admits can `page.evaluate` a string. That string is the page's, and the cases above are what that page was able to send. The check refuses `child_process`, `process`, `process.binding`, `require`, `undici`, and `_serverLauncher` by name, which is what keeps the Node gaps off the path `map test` actually runs (`TestConfig.task.ts` calls `checkSpecFolder` before `guardTestProcess` unless `checkSpecs` is false). `map test` does not pass `checkSpecs: false`. The unchecked configuration is the attack test's.

Nothing in these probes was sent anywhere but loopback.
