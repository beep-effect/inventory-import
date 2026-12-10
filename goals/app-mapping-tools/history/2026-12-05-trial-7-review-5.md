---
type: History
title: Independent review of the guard after the fourth review
description: Grok 4.7 xhigh, a fresh session, reviewed 70b0f847. A page opened while an online browser is taken offline can still store a post, and the sign-in browser still releases listed calls after its landing check.
---

# Independent review of the guard after the fourth review

Reviewer: Grok 4.7 xhigh, a fresh session independent of the implementer and of the earlier reviews. Revision reviewed: `70b0f847ad6ff25a4cbe65b0c7902de1b0f1f655`. The guard was not changed. No browser, dev server, preview, or test suite was started. `Attack.slow.test.ts` was not run. The empty-field and member-shape checks below were executed as a throwaway comparison of the same rules, not committed, and not against a server.

`origin/app-mapping-tools/trial-7` was `a05a6f9ec` at fetch time, one commit ahead of `70b0f847`. That commit only marks step 22 done in `PLAN.md` and `SPEC.md`. It does not change the guard. This review is of `70b0f847`, as asked.

## How it was checked

Read, against the decisions of 5 December: `BrowserGuard.task.ts`, `GuardLock.task.ts`, `CaptureHttp.task.ts`, `CaptureSocket.task.ts`, `CaptureSession.task.ts`, `CaptureRefusals.task.ts`, `Guard.rules.ts`, `RequestGuard.rules.ts`, `WorkerGuard.task.ts`, `ReadGuard.task.ts`, `OwnedBrowser.task.ts`, `StrictJson.rules.ts`, and `targets/inventory-preview.json`. Playwright's in-process launcher (`BrowserServerLauncherImpl.launchServer`, `Chromium.launch`, `BrowserType.launch`, `WebKit`) was read from the installed `playwright-core` bundle. The confirm and upload payloads were read from the catalog contract. No request was sent.

## Gaps

### A page created while an online browser is taken offline still stores a post — Gap

`holdBrowser` takes the context offline, then installs, and closes the browser if that fails (`BrowserGuard.task.ts:497` and `:504`). `setOffline` is a round trip. Until it returns, a browser that was online can still send. The fourth review's reproduction is that window: a DevTools session opened beforehand calls `Target.createTarget` while `installReadGuard` or `installCaptureHttp` is in progress. The new test allows it. `Attack.slow.test.ts` launches the fixture browser online (`Browser.fixture.ts:39`, `offline` defaults to false) and, around the install, opens pages that post. It then checks that the arrival count does not grow after the browser has closed (`Attack.slow.test.ts:758`). It does not require the count to be zero.

Reproduction. Launch the records fixture and an owned browser with `offline: false`. Open a browser CDP session. Start `installReadGuard` and, without awaiting it, from that session:

```ts
await cdp.send("Target.createTarget", { url: fixtureOrigin + "/records" })
```

On the loaded page, post as the fourth review did:

```js
fetch(fixtureOrigin + "/records", {
  method: "POST",
  mode: "no-cors",
  headers: { "content-type": "text/plain" },
  body: "Trial07-nocors"
})
```

The post that leaves before `setOffline` resolves is stored. The install then fails and closes the browser. Closing it does not remove the row.

`map capture` and `map record` launch with `offline: true` before this runs (`OwnedBrowser.task.ts:62`, `VerifiedSession.task.ts:91`). A document that cannot load, and a fetch the browser will not send, do not use this window. The guard's own install on a browser that is still online does. That is the attack the fourth review stored.

Severity: blocks step 24.

Fix: do not install on a browser that is online. Have the caller hand over a context that has been offline since launch, and refuse the install if a request is paused or a document target exists that was not named as the startup page. The race test should expect no arrival whose request started after `holdBrowser` was called.

### The sign-in browser still releases listed calls — Gap

After the landing check, `signedIn` is set and the sign-in browser's `stop` returns without stopping the session and without taking the browser offline (`CaptureSession.task.ts:251`). `offline` runs only when the refusal counter has already stopped the session (`CaptureSession.task.ts:237`). The comment on that flag says the browser may not write (`CaptureSession.task.ts:217`).

Listed calls do not consult `mayWrite`. `mayWrite` is false for the whole sign-in browser, because `recording` is still false (`CaptureSession.task.ts:261`). `business` withholds when `mayWrite` is false (`CaptureHttp.task.ts:476`). `businessRoute` returns nothing for a `Call` (`CaptureHttpBinding.rules.ts:78`), and every import route in `inventory-preview.json` is a `Call`. Those go through `release` (`CaptureHttp.task.ts:548`), which fetches when the shape passes. Aborting the page's fetch does not cancel that fetch: `fulfill` ignores a page that has let go (`CaptureHttp.task.ts:361`), and the server has already been given the copy.

The sign-in document is the app. Headed capture waits on the landing selector with no timeout (`CaptureSession.task.ts:275`). A timer armed on the login page survives a client-side sign-in. Once the session cookie is set it sends:

```js
setInterval(() => {
  fetch("/api/v1/imports/uploads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      key: "trial07-signin",
      chunkCount: 1,
      rowCount: 1,
      head: {
        fileName: "a.csv",
        kind: "Csv",
        sheet: null,
        headerRowNumber: 1,
        notes: [],
        columns: [{ index: 0, letter: "A", label: "sku" }]
      }
    })
  })
}, 200)
```

`notes: []` is an empty array at a listed field. The column leaves are listed. `UploadStartWire` accepts that body (`Upload.payload.ts:99`, `UploadKey` is a string of 1 to 64 characters). The server starts an upload. The same path sends a confirm once an import id and a press are known:

```json
{"commandId":"<one id>","seen":0,"shown":"<digest>","revision":0,"madeOn":{},"set":{},"clear":[]}
```

to `POST /api/v1/imports/<id>/commit`. That is the body the walk stored, and the server writes the ready rows. A fetch already handed to `context.request.fetch` is not pulled back when the sign-in browser closes, and the swallowed `stop` means a "context disposed" on the reply does not end the session. The recording browser then opens on a server that already took the write.

The sign-in `POST /api/auth/sign-in/email` is the same kind of call and has to be released while `signingIn` is true. Member reads are too: the app posts them, and the shape check is what keeps a command such as `DecideGroup` out (its input has fields that are not listed). Upload, chunk, finish, commit, and take-back are the writes.

Severity: blocks step 24.

Fix: while `mayWrite` is false, `release` sends a read (`GET`, `HEAD`, `OPTIONS`) and, only while `signingIn` is true, the sign-in route. It does not send upload, chunk, finish, commit, or take-back. When `signedIn` becomes true, take that browser offline before closing it, and fail a call that has not yet been fetched. Which of those routes the landing page needs is the choice under Needs Benjamin.

### The startup page keeps its peer-connection constructors — Gap

The named startup page is not set up (`BrowserGuard.task.ts:667`). The refusal script is an init script (`ReadGuard.task.ts:98`), which runs in a document created or navigated afterwards, not in the blank page that is already open. `routeWebSocket` can replace `WebSocket`. It does not replace `RTCPeerConnection`, `WebSocketStream`, or `WebTransport`. Those stay the browser's constructors until `Target.closeTarget` runs at the end of install.

Reproduction. Launch with `offline: true`, so the startup page is named. Before `installReadGuard` returns, on `context.pages()[0]`:

```js
const pc = new RTCPeerConnection()
pc.createDataChannel("trial07")
```

`new RTCPeerConnection` does not throw. A data channel can send to a local peer during the install. This target's API is HTTP, and the context is offline, so this probe does not show a row stored by the fixture. It is the channel the peer-connection refusal was added for, left open on the one page the install keeps.

Severity: does not block step 24.

Fix: evaluate the same constructor refusal on the named startup page before any other script, and again on the blank page that replaces it if that page was created by `Target.createTarget` rather than by Playwright.

## Cases

### Review 4's four fixes

| Case | Verdict |
| --- | --- |
| Page created during install, browser launched offline | Stopped |
| Page created during install, browser still online | Gap |
| `_serverLauncher.launchServer` saved before the lock | Stopped |
| Read-socket frame, duplicate keys or a nested payload | Stopped |
| A call the rules allow, after the stop | Stopped |

`openOwnedBrowser` with `offline: true` never puts the context online until `holdBrowser` has finished (`holdBrowser` goes online only after `installHold` returns, `BrowserGuard.task.ts:507`). A failed install closes the browser and does not go online. A document that has not loaded cannot post. That is the capture and record path.

A saved `_serverLauncher.launchServer` calls `createPlaywright` and then `chromium.launch` (`browserServerImpl.ts` in the Playwright bundle). `holdServerLaunch` wraps `Chromium.prototype.launch`, and WebKit does not override `launch`, so the same pass wraps `BrowserType.prototype.launch`. The wrapper rejects unless the dispatcher's own launch set the flag (`BrowserGuard.task.ts:311`). The flag is cleared in `finally` as soon as the dispatcher method returns its promise, so a later call does not see it set. The saved client function is the lookup the fourth review made, and it now hits that wrapper. Not re-run.

A live-read frame is re-encoded from the decoded value (`CaptureSocket.task.ts:383`) after `hasDuplicateKeys` and a payload shape that rejects anything nested (`CaptureSocket.task.ts:74`). A duplicate `tag`, or a `payload` that holds an object, is not sent. A flat object of scalars is sent when the socket's `read` parameter names the same keys. That is the listed read, re-encoded, not the page's bytes.

After the counter stops, `release` and `business` both consult `halted` before `fetchReply` (`CaptureHttp.task.ts:569` and `:492`), and the session takes the browser offline (`CaptureSession.task.ts:236`). A call admitted before that check can still finish. A call that has not reached `fetchReply` is not sent.

### Startup page

| Case | Verdict |
| --- | --- |
| Named page after it navigated, including back to `about:blank` | Stopped |
| A second page, or a wrong target id | Stopped |
| Peer connections on the named page while it is still open | Gap |

`neverNavigated` requires one history entry, at `about:blank` (`BrowserGuard.task.ts:447`). A `data:` navigation, or a return to `about:blank`, fails that check, the install fails, and the browser is closed. A second page is in the early-target list. Naming a different id leaves the real blank page in that list.

### Dedicated workers

| Case | Verdict |
| --- | --- |
| Dedicated worker the guard paused, HTTP write | Stopped |
| Shared or service worker | Stopped |
| Worker the guard did not hold | Stopped |

`setUp` evaluates the socket refusal and records the target before `Runtime.runIfWaitingForDebugger` (`BrowserGuard.task.ts:626`). `WorkerGuard` admits a dedicated worker only when `answeredByCapture` and, if `heldWorker` is still false, for up to three seconds (`WorkerGuard.task.ts:78`). A worker that attaches without `waitingForDebugger` closes the browser (`BrowserGuard.task.ts:668`). A shared or service worker stops the session at once. Not re-run.

### Empty-only fields

| Case | Verdict |
| --- | --- |
| `set: {}`, `clear: []` | Passes, as the rule allows |
| `clear: ["12.unitOfMeasure"]`, `set: {"12": {}}`, `clear: [[]]`, `set: "x"`, `clear: 0`, `set: null` | Stopped |
| `set: []`, `clear: {}` | Guard passes; the confirm schema rejects them |
| `madeOn: {"row-1": 1}` with empty `set` and `clear` | Stopped by the shape check |

`exactlyAt` returns the value at the path, and an array along the way is entered per item (`Guard.rules.ts:94`). `isEmptyValue` is an empty array or an object with no keys (`Guard.rules.ts:107`). A missing path is not a filled value (`every` on no values), so a body that omits `set` passes the empty check; `ConfirmRequest` still requires the keys, so the server rejects it and writes nothing. A non-empty array, a keyed object, a string, a number, or `null` is refused before the request is fetched. `set: []` and `clear: {}` are empty in the sense the decision states, so the guard passes them; the confirm schema wants an object and an array respectively and rejects the swapped containers. Checked by running those bodies through the same walk, not by a browser.

### Stop count

| Case | Verdict |
| --- | --- |
| Same path, query changed, three times | Stopped |
| `GET` or `HEAD` to another host, or a socket upgrade to one, three times | Not counted, and not sent |
| `POST` to another host, three times | Stopped |
| Three refused reads on the target's own host | Stopped |

`offTarget` requires a parsed host that is not in `target.hosts`, and either the key `socket-upgrade` or the reason `Origin is outside the target` with method `GET` or `HEAD` (`CaptureRefusals.task.ts:110`). A `POST` keeps its method and is counted. The preview hosts are `localhost:4173`, which is `URL.host` for that origin, so a read of the preview is on-target and counts. An ignored socket uses the key `socket-ignored` and is not counted; it is still refused.

### The three capture fixes

| Case | Verdict |
| --- | --- |
| Sign-in browser, after the landing check | Gap |
| Reply deadline 15 s | Stopped |
| Page aborts a held request | Stopped |

The deadline is the timeout on `context.request.fetch` (`CaptureHttp.task.ts:339`). The body is already the canonical string. `halted` is checked immediately before that fetch. A stop during the wait does not cancel a fetch that has started; that was true at 5 s as well. The longer wait does not admit a request that had not passed.

An abort does not continue the browser's paused request. Capture sends only by `fetchReply`, and only after the judge passes. A refused post is `fail`ed, not fetched. An admitted call that the page then aborts still completes on the server, and `fulfill` no longer stops the session. That is the admitted call, not a refused one wearing an abort.

### Preview member rule

| Case | Verdict |
| --- | --- |
| `atLeast: []` and `atLeast: [{stream, version}]` | Passes, as listed |
| `atLeast: ["not-a-receipt"]`, or `stream: ["s"]` | Guard passes; `AtLeastJson` rejects it |
| `atLeast: [{stream, version, sig}]` | Stopped |
| `tag: "DecideGroup"` with only `input.importId` | Guard passes; the command schema rejects it |
| `tag: "ReopenImport"` with `seen` | Stopped |

Listing `body.payload.atLeast` is what lets an empty array through, and listing `.stream` and `.version` is what lets a receipt object through. A scalar, or an array of scalars, at either path also passes, because a scalar item takes the array's path (`Guard.rules.ts:79`). `AtLeastJson` is a receipt or an array of receipts (`Query.ts` in `@alchemy.run/domain`: `stream` string, `version` number, optional `sig`). A string, or `stream` as an array, fails that schema and the handler does not run. `sig` is not listed, so a signed receipt is refused. A command whose input has any field besides `importId` is refused. `DecideGroup` with only `importId` matches the listed shape and is sent; its command schema requires the rest, so it does not record. Checked by the shape walk, not by a server.

## Verdict

Step 24 cannot close on `70b0f847`. Two attacks still get a write through: a post from a page created while an online browser is being taken offline, and a listed upload or confirm from the sign-in browser after the person is signed in. The startup page's peer-connection constructors are a third gap and do not, on this target, store a row.

## Needs Benjamin

The sign-in browser has to send some calls. The sign-in `POST` is one, and the app's member reads are posts too. Upload, chunk, finish, commit, and take-back are the writes.

1. Release reads, the sign-in post while `signingIn` is true, and the member reads. Hold upload, chunk, finish, commit, and take-back until `mayWrite`. Take the sign-in browser offline when the landing check passes. Recommended: the landing screen can load, and a confirm or an upload from that browser never reaches the server.
2. Release every listed call for the whole sign-in, and drop the claim that the browser may not write. A script on the login page can stage a file and, with a press in hand, confirm it.
3. Release no post except the sign-in route until recording. Member reads fail until the recording browser opens. The landing check must not depend on them.
