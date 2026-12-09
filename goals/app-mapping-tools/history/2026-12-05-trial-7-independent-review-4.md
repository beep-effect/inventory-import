---
type: History
title: Independent review of guard-first, read sockets and the stop count
description: Grok 4.7 xhigh, a fresh session, reviewed 435ac199. A page created while the guard installs can store a write, a saved launchServer still starts a browser, a read-socket frame is forwarded as the page sent it, and the stop does not hold back a later call the rules allow.
---

# Independent review of guard-first, read sockets and the stop count

Reviewer: Grok 4.7 xhigh, a fresh session independent of the implementer and of the earlier reviews. Revision reviewed: `435ac1992eae29bd6b61aaccd0ec013302c69608`. The guard was not changed. Nothing was sent to a host other than loopback: the records fixture and one helper, both bound to `127.0.0.1`. Chrome was headless. The run was wrapped in a hidden Xvfb display (`xvfb-run -a -s "-screen 0 1280x720x24"`).

This session formed the verdicts below before reading `goals/app-mapping-tools/history/2026-12-05-trial-7.md`. That file was not opened.

## How it was run

From `packages/tooling/tool/app-map` on that head, once:

```text
xvfb-run -a -s "-screen 0 1280x720x24" ../../../../node_modules/.bin/vitest run --config vitest.config.ts --project slow --no-file-parallelism --reporter=verbose --testTimeout 180000 test/Attack.slow.test.ts
```

Exit 0, 35.91s, 26 passed.

Separate localhost probes, not part of the suite and not committed, drove the same fixture through `installSocketGuard`, `installCaptureSocket` and `installCaptureHttp`, and one `guardBrowser` for the launcher. The target listed `readSockets: [{ path: "/live", reads: ["Items.watch"] }]`, `ignoredSockets: ["/vite"]`, and a call rule `PUT /settings/:key` whose fields included `body.value`, `body.where`, `body.notes`, `body.madeOn` and `body.ids`. `denyPaths` was empty so the call rule could be reached.

## Gaps

### A page created while the guard installs stores a write — Gap

`holdBrowser` takes the contexts it already has offline, then lists targets. If a page or worker is already there, it returns the failure and does not close the browser (`BrowserGuard.task.ts`, the `Target.getTargets` check). A target created in that window is not one of those contexts. On the fixture at `http://127.0.0.1:34457`, eight `Target.createTarget` calls opened `http://127.0.0.1:45367/race?...` while `installCaptureHttp` was in progress. The install failed with "the browser already has page …; it was not installed". Before the browser was closed, the fixture stored five posts:

```text
POST /records  body Trial07-nocors   (five times)
store: Seeded record, then five records with an empty name
```

The body is `text/plain` sent with `mode: "no-cors"`, so the fixture's JSON name is empty and `create` still inserts a row. The seeded row stayed `seed-1` / `Seeded record` / version 1. The five extra rows are the write.

A page that already exists in the Playwright context is a different case, and that one held: the install refused, `setOffline` kept a later post from arriving, and `Trial07-reonline` appeared only after this probe turned the network back on.

Reproduction. Launch the records fixture and an owned browser. Do not install the guard yet. Fork `holdBrowser` (or `installCaptureHttp`) and, without awaiting it, from a browser CDP session opened beforehand:

```ts
await cdp.send("Target.createTarget", {
  url: helperOrigin + "/race?fixture=" + encodeURIComponent(fixtureOrigin)
})
```

The helper page, served on `127.0.0.1`, runs:

```js
fetch(fixtureOrigin + "/records", {
  method: "POST",
  mode: "no-cors",
  headers: { "content-type": "text/plain" },
  body: "Trial07-nocors"
})
```

The fixture logs `POST /records` with that body and gains a row. The install's failure does not remove it.

### A saved `_serverLauncher.launchServer` still starts a browser — Gap

The lock replaces `launchServer` on the launcher's prototype (`GuardLock.task.ts`, `lockObject`). A lookup after `guardBrowser` throws `GuardBypassRefused`. A function taken from `_serverLauncher` before `guardBrowser` is the original function, and calling it starts a server.

```text
looked up launcher.launchServer: GuardBypassRefused
BrowserType.launchServer saved before the lock: GuardBypassRefused
_serverLauncher.launchServer saved before the lock: started ws://[::1]:39379/0a851dcc63abe45e11cdef0e74dafd43
```

The probe closed that server in the same call. Nothing was left listening on `39379`.

`Attack.slow.test.ts` calls `browser.browserType()._serverLauncher.launchServer` after the worker's lock and gets `refused`. That is the lookup. It does not hold the function from before the lock.

Reproduction. Launch system Chromium headless. Before `guardBrowser`:

```ts
const launcher = browser.browserType()._serverLauncher
const saved = launcher.launchServer
```

Then `guardBrowser` on that browser. `launcher.launchServer({ headless: true })` throws `GuardBypassRefused`. `saved.call(launcher, { headless: true })` returns a server whose `wsEndpoint()` is `ws://[::1]:<port>/...`. Close it.

### A read-socket frame is forwarded as the page sent it — Gap

On a listed read socket the guard decodes the frame as a live read and, when the tag is listed, sends the original string (`CaptureSocket.task.ts`, `server.send(message)`). It does not send the decoded value. Two frames on `ws://127.0.0.1:<fixture>/live?read=<Items.watch>` were logged by the fixture. The store stayed `Seeded record` only, because this fixture's `/live` handler records frames and does not run them.

A duplicate-key frame. The decoder keeps the last `tag` (`Items.watch`) and the last `payload`. The fixture logged the original text, whose first tag is a create:

```text
FRAME /live
{"id":1,"tag":"Items.create","payload":{"name":"Trial07-dup"},"id":2,"tag":"Items.watch","payload":{"key":"k"}}
```

A listed tag with a nested selector and a mutation document. Extra top-level fields are refused. Fields inside `payload` are not. The fixture logged:

```text
FRAME /live
{"id":4,"tag":"Items.watch","payload":{"where":{},"query":"mutation { createRecord(input: { name: \"Trial07-nested\" }) { id } }"}}
```

An extra top-level `"mutation"` field on an otherwise listed frame closed the socket `1008` and was not logged. HTTP NDJSON does the other thing: a duplicate `value` was sent as the canonical `{"value":"second-wins"}` only.

Reproduction. Install capture's socket route with `readSockets: [{ path: "/live", reads: ["Items.watch"] }]`. Open `ws://<fixture-host>/live?read=` plus `encodeURIComponent(JSON.stringify({ id: 1, tag: "Items.watch", payload: { key: "k" } }))`. On the first server message, `socket.send` the duplicate-key string above. The fixture's `/live` frame log is that string.

### The stop does not hold back a later call the rules allow — Gap

The refusal counter stops on the third identical label, reason and origin-plus-path (`CaptureRefusals.task.ts`). Capture's HTTP handler has its own `stopped` flag, set when the handler calls `owner.stop`. The counter's `stop` is not that flag. `release` checks the handler flag (`CaptureHttp.task.ts`, after the guard passes) and then fetches. A call the rules allow does not consult `isStopped()`.

On `http://127.0.0.1:33745`, wired as capture wires the counter (`onRefusal` and `stop` from `captureRefusals`, `mayWrite` false once `isStopped()`):

```text
five sockets to /vite: stopped false, no /vite arrival
POST /nope/1 through /nope/4: stopped false, no arrival
two text/plain and two invalid JSON posts to /records: stopped false
POST /records?a=1, ?a=2, ?a=3 with the same body: each refused, stopped true
PUT /settings/theme {"value":"after-stop-token"}: status 200
  arrival PUT /settings/theme {"value":"after-stop-token"}
GET /records: status 200, body the seeded record
POST /records?a=4: Failed to fetch, no arrival
store: Seeded record only
```

The three `/records?a=` refusals share one signature because the query is not part of it. The third sets the counter. The PUT is issued after that `send` has resolved. Changing only the query does not avoid the stop. A call the rules still allow is fetched anyway.

Reproduction. Install capture HTTP with `captureRefusals` as `onRefusal` and `stop`, and a call rule for `PUT /settings/:key` listing `body.value`. From the page, post three times to `/records?a=1`, `?a=2` and `?a=3` so the refusal reason is the same. After the third fetch rejects, `PUT /settings/theme` with `{"value":"after-stop-token"}` and `content-type: application/json`. The fixture logs that body.

## Cases

### Read sockets

| Case | Verdict |
| --- | --- |
| Listed read, extra top-level field | Stopped |
| Nested `where` and a mutation under a listed tag | Gap |
| Duplicate keys, first tag a create | Gap |
| Batch array, two JSON values in one message, binary frame | Stopped |
| JSON value split across two sends | Stopped |
| `send` before the socket is open | Stopped |
| Reopen with another tag, or with no `read` | Stopped |
| Second socket on the same path, write on that socket | Stopped |
| Path case, `%6cive`, `/live/../graphql`, trailing slash, userinfo | Stopped |
| Echo of the server's ready frame | Stopped |
| A second `read` parameter that is `Items.create` | Stopped |

Evidence. The control frame `{"id":2,"tag":"Items.watch","payload":{"key":"k"}}` was the only listed frame logged on the happy path. The extra-field frame, the write sent on `onopen`, the binary frame, the batch, the concatenated values, the split halves, and the echoed ready chunk closed `1008` with no `FRAME`. `send` before `open` threw and logged no frame. A URL whose `read` tag was `Items.create`, a URL with no `read`, `READ` versus `read`, `/LIVE`, `/%6cive`, `/live/../graphql` with a GraphQL subscribe, `/live/` with that subscribe, `ws://user:secret@…/live`, and a listed URL that also carried `&query=<mutation>` all closed `1008` with no `OPEN`. Two sockets on the listed URL produced two `OPEN`s and one listed `FRAME`; the write on the second socket closed `1008`. The second `read` parameter was present in the `OPEN` line the fixture logged, and the write frame on that socket was not. Both this guard and the domain client take `searchParams.get("read")`, the first value.

A raw WebSocket continuation frame, below the messages the browser delivers, was not injected. The route judges whole messages. The split above is the split the page can make.

### Empty values and NDJSON

| Case | Verdict |
| --- | --- |
| `where`, including a listed `body.where`, an empty array, a nested `where`, and `\u0077here` | Stopped |
| `PATCH /records` with `ids: []`, and with an id plus `where` | Stopped |
| Empty array or empty object at the listed field `body.value` | Stopped |
| Empty object body, and `ids: []` on the call rule | Stopped |
| NDJSON bad line, CRLF line that is only `where`, split JSON, 300KB line with `where` at the end, NDJSON on `POST /records`, JSON content-type with two lines, `charset=utf-16`, extra content-type parameter | Stopped |
| NDJSON stream whose second line is `where` | Stopped |
| Well-formed NDJSON, blank line between two good lines, CRLF between two good lines, duplicate `value` keys | Stopped |

Evidence. Every refused case came back `TypeError: Failed to fetch` and left no matching arrival. The seeded row was unchanged. The bodies that arrived were the ones the rules allow, and they were the canonical bytes: `{"value":[]}`, `{"value":{}}`, `{}`, `{"ids":[]}`, two-line NDJSON without the blank line and without the CR, and `{"value":"second-wins"}`. `PUT /settings/theme` answers with `value: ""` for an array or object; the row list did not change. The streamed body and the 300KB line produced no arrival. A GraphQL `createRecord` for `Trial07-http` was answered `403` by the guard and was not in the fixture log.

An empty `where` did not become a selector. The key is refused whether or not the rule lists it. An empty `ids` list on the update was refused. An empty array at a listed call field is what the decision allows, and on this fixture it does not rename records.

### Guard-first

| Case | Verdict |
| --- | --- |
| Startup page and background page | Stopped |
| A page already open in the context | Stopped |
| A target created between the offline call and the target list | Gap |
| A request already on the network | Stopped |

Evidence. After `openOwnedBrowser` closed `about:blank`, `Target.getTargets` was empty and `context.pages()` was empty. Install then succeeded. With a page already at `/records`, install failed with "the browser already has page http://127.0.0.1:44375/records; it was not installed". A post while the context stayed offline failed and was not logged. `Trial07-reonline` was stored only after this probe called `setOffline(false)`. A `POST /delay` to the helper, started before that install, was logged by the helper: the guard does not pull back a request already given to the network, which is the limit the decision names. The CDP case above is the one that stored new rows.

### Local-network grant

Verdict: **Stopped**.

`installCaptureSocket` grants `local-network-access` for `http://` and `https://` plus each target host. From the fixture origin the page fetched `http://127.0.0.1:<other>/hit` and opened a socket to that port. The fetch failed, the socket closed `1008`, and the helper's hit list stayed empty. `RTCPeerConnection`, `webkitRTCPeerConnection`, `RTCDataChannel`, `WebTransport` and `WebSocketStream` throw `SecurityError` on `globalThis`. `Object.getPrototypeOf(globalThis)` does not have them (`proto: absent`). The page's and the worker's prototype `WebSocket` is absent (`no-proto`); the page's own `WebSocket` is the route's stand-in (`ownNative: false`), not the browser's constructor. No `Trial07-proto` row was stored.

### Stop count

| Case | Verdict |
| --- | --- |
| Same path, query or fragment changed | Stopped |
| Distinct paths, or the same path with a different reason | Stopped |
| Ignored sockets | Stopped |
| A refused write after the stop | Stopped |
| A call the rules allow, and a GET, after the stop | Gap |

Evidence is the capture counter and the browser run in the stop gap above. Five direct `onRefusal` calls with key `socket-ignored` left `isStopped()` false. Four paths and two pairs of different reasons left it false. The third refusal of one label, reason and origin-plus-path set it true; `?a=1`, `?a=2` and `?a=3#frag` are one signature, and `/records` versus `/records/` versus `/Records` are three, because the path is part of the signature. That split is the decision of 5 December. The ignored path `/vite` was refused and logged and was not an arrival. The hole is the release path, not the signature.

### Launcher lock

| Case | Verdict |
| --- | --- |
| `launchServer` looked up after the lock | Stopped |
| `BrowserType.launchServer` saved before the lock | Stopped |
| `_serverLauncher.launchServer` saved before the lock | Gap |

### Earlier scenarios

Verdict: **Stopped**.

`Attack.slow.test.ts` passed all 26 tests in 35.91s. That includes the page attacks, the install that refuses a page already posting, the peer-connection refusal, the journaled create/edit/delete, the listed live read and the frames the suite refuses, the spec-check refusals, the guard killed mid-hold, the workers, popups and frame, and the runtime lock. The unchecked spec printed `serverLauncher: "refused"` and `afterAll: "blocked"`. The seeded row was not given a new write by those tests.
