---
type: History
title: Independent review of the guard after the fifth review
description: Grok 4.7, a fresh session, reviewed b5a7dd8e. The offline mark is the current flag, so a context that has been online is installed after it is put back, and a sign-in host still releases every method while the person signs in.
---

# Independent review of the guard after the fifth review

Reviewer: Grok 4.7, a fresh session independent of the implementer and of the earlier reviews. Revision reviewed: `b5a7dd8e1e38ec24fee858b202c286c39f20bc3e`, which was `origin/app-mapping-tools/trial-7` at fetch. The guard was not changed. No browser, dev server, preview, or test suite was started. `Attack.slow.test.ts` was not run.

## How it was checked

Read, against the decisions of 5 December, the diff `90e5b46e..b5a7dd8e` and the resulting `BrowserGuard.task.ts`, `OwnedBrowser.task.ts`, `GuardLock.task.ts`, `Guard.rules.ts`, `RequestGuard.rules.ts`, `Graphql.rules.ts`, `CaptureSession.task.ts`, `CaptureHttp.task.ts`, `ReadGuard.task.ts`, and `targets/inventory-preview.json`. Playwright 1.65's context `setOffline` and worker attach were read from the local 1.65.1 bundle (`CRNetworkManager`, `BrowserContext.setOffline`, `FrameSession._initializeWorker`). The repo pins 1.65.2; that tarball was not in the cache. No request was sent.

## Gaps

### A context that has been online is still installed — Gap

`heldOffline` is not a history of the network. `nameOfflineContext` appends the context (`BrowserGuard.task.ts:428`). The check then passes unless Playwright's current `_options.offline` is `false` (`BrowserGuard.task.ts:433`). The comment says the server "does not say went online since". `BrowserContext.setOffline` assigns `_options.offline` to the boolean it was just given, so `setOffline(true)` after `setOffline(false)` makes the context look never-online again. `undefined` passes too. `holdBrowser` asks this only of the contexts it was handed (`BrowserGuard.task.ts:544` and `:561`). A second context of the same browser is not one of them when the owner is the first context.

Reproduction, on the records fixture, after `openOwnedBrowser({ offline: true })`. The startup page stays `about:blank`. The extra page is the one that posts:

```ts
await context.setOffline(false)
const extra = await context.newPage()
await extra.goto(fixtureOrigin + "/records")
await extra.evaluate(() =>
  fetch(location.origin + "/records", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Trial07-reset" })
  })
)
await extra.close()
await context.setOffline(true)
```

`nameOfflineContext` already ran at launch. `heldOffline` is true again. `Target.getTargets` shows only the named blank page, its history is one `about:blank` entry, and its constructors are still the refusals from launch. `installReadGuard` installs and then puts the context online. The row is already stored. The same post from `browser.newContext()`, or from a DevTools `Target.createBrowserContext`, does not need the flag reset: that context was never named and is online, and `holdBrowser` on the first context does not look at it. Closing the browser when the extra page is still in the target list does not remove the row. The new attack test posts only inside the context that was launched offline (`Attack.slow.test.ts` around the DevTools race), which is the case this does not save.

A second call that finds an install already running does wait, and only then calls `setOffline(false)` (`BrowserGuard.task.ts:570` and `:583`). That wait is safe for a context the hook created offline, because `Fetch.enable` has finished before the deferred completes. It does not cover a context that never enters `holdBrowser`. The waited call also does not read `heldOffline` again, so a context that passed the check and was put online during the wait is still brought online at the end.

A worker on the named context is the same hole without a second context. Playwright attaches the worker session with the parent frame as `workerFrame`, and `_setOfflineForSession` returns without `Network.emulateNetworkConditions` when that value is set. It then resumes the worker. The page session is the one that was set offline. A blob worker started on the startup page before `installReadGuard` is therefore not the offline session. Not run. `Fetch.enable` is not on yet, so the guard does not see the request either. If the worker has exited before `Target.getTargets`, the install still succeeds.

Severity: blocks step 24.

Fix: record a context as offline only inside the launch that created it, and clear that record on any `setOffline(false)` without a way to set it back. Refuse the install when the browser has any target, or any browser context, that was not part of that launch. Do not resume a worker, or any other target, until browser-level `Fetch` is enabled and that target's own network is offline. The race test should post from a second context and from a worker and expect no arrival, including when the extra page is closed before install.

### A sign-in host still releases every method — Gap

`writesHeld` is consulted in `authorizeWrite` (`Guard.rules.ts:183`). `decide` never gets there for a sign-in host. While `signingIn` is true, any reachable request to `signInHosts` is a pass (`RequestGuard.rules.ts:333`), of any method, listed or not. The new decision says the sign-in browser sends reads and the sign-in post, and holds every write. The schema text still says a sign-in host is reached "by any method". The token rule in `SignInHosts.slow.test.ts` is `effect: "Write"`, and the test only shows that the page did not send it during sign-in.

Reproduction. Target as that test builds it, `signingIn` true, on the auth host:

```js
fetch("/oauth/revoke", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{}"
})
```

`/oauth/token` is the same, and it is the call the rule labels `Write`. Neither is held. An unlisted path on that host is sent too. `release` then calls `context.request.fetch` (`CaptureHttp.task.ts:335`), which is the Playwright server's request, not the paused page request. `signedIn = true` runs before `setOffline(true)` (`CaptureSession.task.ts:283`), and `isStopped` does refuse a call that has not yet passed `halted`. A call that has already entered `fetchReply` is not cancelled by either line, and `setOffline` is ignored if it fails. The slow member read in `SignInBrowser.slow.test.ts` is that window on purpose: it is still on the server after the landing check. A sign-in-host POST started in the same window finishes the same way.

On the preview target this short-circuit does not fire: `signInHosts` is unset, and upload, commit and take-back are `Write` on the app host, so `authorizeWrite` refuses them for the whole sign-in browser. A GraphQL mutation is refused the same way (`Graphql.rules.ts:155` passes `writesHeld` into `judgeRule`). A GraphQL query is `pass` with no rule and no `writesHeld` (`Graphql.rules.ts:157`). The preview target has no GraphQL path. A query whose resolver writes would be sent; the records fixture's query fields do not write.

Severity: blocks step 24.

Fix: a sign-in host gets the same hold as the app host. Pass `GET`, `HEAD` and `OPTIONS`, and a `SignIn` rule while `signingIn` is true. Refuse every other method, listed or not. Fail a `context.request.fetch` that has not returned when `signedIn` becomes true. The landing check's test should POST to the auth host before the selector appears and expect no arrival.

### The startup page's constructor check does not cover a child realm — Gap

`socketsRefused` is true when every name is missing or non-configurable (`BrowserGuard.task.ts:172`). It does not require the constructor to throw, and `Runtime.evaluate` runs in the main world of that one target (`BrowserGuard.task.ts:489`). `RTCDataChannel` is often absent on `globalThis`; an absent name counts as refused, and a data channel is opened from `RTCPeerConnection` in whichever realm still has it. An `about:blank`, `blob:` or `data:` child of the startup page is not a second target, so `neverNavigated` does not see it. `openOwnedBrowser` locks constructors only on `pages()[0]` (`OwnedBrowser.task.ts:96`).

The page that replaces the startup page is resumed as a document with no constructor refusal (`BrowserGuard.task.ts:699`). `installSocketGuard` has already registered the init script and `routeWebSocket`, and the attack test reads `refused` from that page's main world after install returns. A child realm created in the same turn as the frame does not wait for that script. `navigator.sendBeacon`, `fetch` with `keepalive`, and `EventSource` are not in the refusal list. After `Fetch.enable` they are ordinary requests and the judge sees them. Before it, the main frame is the session Playwright did set offline; a worker is the case above.

Severity: does not block step 24. On this target a peer connection does not store a row. `sendBeacon` and `fetch` do, and they are held once `Fetch` is on.

Fix: evaluate the refusal in every frame the startup page already has, and on the replacement page before `Runtime.runIfWaitingForDebugger`, not only in the main world after install returns. Treat a present constructor as refused only when a call throws. The replacement check should include an `about:blank` iframe and a blob worker, not only the three names `openSockets` constructs in the main world.

### `guardBrowser` does not treat a locked launch as an offline one — Gap

`lockedBrowsers` is filled only when the wrapped `_createRemoteObject` returns an object whose `_type` is `Browser` (`GuardLock.task.ts:253`). `guardBrowser` compares that object by reference and closes any other (`GuardLock.task.ts:425`). A browser launched before the lock is not on the list. The list is not exported, and the check cannot be satisfied by changing `_type` on an older object. That part of the decision holds.

A browser the locked client launches with `chromium.launch` is on the list even though its default context was never named and never launched offline. `holdBrowser` on that browser uses `browser.contexts()`. With no Playwright context, `wasOnline` is empty and the offline check does not run. A page already open in the default context fails the early-target check and the browser is closed; a request that page already sent is not pulled back. Headless launch with no URL does not open such a page. Not a forge of the lock, and not a write by itself.

Severity: does not block step 24.

Fix: `guardBrowser` should refuse a browser that has no context named offline from launch, including when `contexts()` is empty, and should refuse if `Target.getTargets` shows a page it did not name.

## Cases

### The fifth review's three fixes

| Case | Verdict |
| --- | --- |
| Install on a context launched online, flag still `false` | Stopped |
| Same context after `setOffline(false)`, a post, `setOffline(true)` | Gap |
| Second Playwright or DevTools context, online, then install on the first | Gap |
| Worker on the named offline context, before `Fetch.enable` | Gap |
| Sign-in browser, `Write` call on the app host | Stopped |
| Sign-in host, any POST while `signingIn` | Gap |
| Read already inside `context.request.fetch` when the landing check passes | Sent, as the slow read is |
| Startup page main world, `RTCPeerConnection` | Stopped |
| Child realm, or the replacement page before its init script | Gap |

`mayWrite` is false for the whole sign-in browser (`CaptureSession.task.ts:265`), and `authorizeWrite` refuses a `Write` call, a create, an update, a delete and a child before `fetchReply`. The preview rules mark upload, chunk, finish, commit and take-back as `Write`, and the sign-in post as `SignIn`. Those app-host writes do not get a second chance when `recording` becomes true: a refusal is final in the pace, not a held request released later.

### Effect labels

| Case | Verdict |
| --- | --- |
| Preview upload or commit, `writesHeld` | Stopped |
| `POST /api/model/catalog/member/` with `tag: "ImportStatus.get"` and `payload.input.importId` | Passes, as the rule says |
| Same route, `tag: "ReopenImport"`, body only `importId` | Guard passes; the command requires `seen` and does not record |
| Same route, `tag: "ReopenImport"`, with `seen` | Stopped, unlisted field |
| GraphQL mutation `createRecord`, `writesHeld` | Stopped |
| GraphQL query, `writesHeld` | Passes, with no rule |
| GraphQL mutation whose rule is `Call` / `Read` | Would pass; no shipped rule is that |

Nothing in the schema checks that a `Read` rule's body is a read. `body.tag` on the member rule is any string (`targets/inventory-preview.json:77`). The member commands that write take fields the rule does not list, so the server rejects the body the guard would send. That is the current target, not a check.

### Startup page and `guardBrowser`

| Case | Verdict |
| --- | --- |
| Named page navigated, or a second Playwright page | Stopped |
| `guardBrowser` on a browser launched before the lock | Stopped |
| `guardBrowser` on a locked `chromium.launch` with no Playwright context | Not proved as a write |

## Verdict

Step 24 cannot close on `b5a7dd8e`. Two attacks still get a write through. A context the guard treats as never-online can be put online and back, or can grow a second context or a worker, and the post lands before the install that then succeeds or closes the browser too late. While the person is signing in, a sign-in host still releases every method, and a request already handed to `context.request.fetch` is not stopped by the landing check.

## Needs Benjamin

Sign-in hosts are still described as reachable by any method until the landing check, and that path ignores the write hold decided today.

1. On a sign-in host, pass reads and a `SignIn` rule only, and hold every other method. A token call that must happen during sign-in is a `SignIn` rule. Recommended: an unlisted POST to the auth host never leaves the browser, and the token rule labelled `Write` stays held until recording.
2. Keep every method on a sign-in host until landing, and narrow today's decision so it does not cover that host.
3. Pass every method only for the redirect that completes sign-in, and refuse a POST that is not a `SignIn` rule.
