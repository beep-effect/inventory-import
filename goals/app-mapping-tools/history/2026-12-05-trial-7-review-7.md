---
type: History
title: Independent review of the guard after the sixth review
description: Grok 4.7, a fresh session, reviewed b6de2b4a. The sixth review's write paths hold. A headed owned browser still opens on the person's own X screen when APP_MAP_HIDDEN_DISPLAY names it.
---

# Independent review of the guard after the sixth review

Reviewer: Grok 4.7, a fresh session independent of the implementer and of the earlier reviews. Revision reviewed: `b6de2b4aa892fbc2d8cc615c758a842a6f6d63d5`, which was `origin/app-mapping-tools/trial-7` at fetch. No browser, dev server, preview, or test was started.

## How it was checked

Read, against the decisions of 5 December, the diff `b5a7dd8e..b6de2b4a` and the resulting `BrowserGuard.task.ts`, `OwnedBrowser.task.ts`, `VerifiedSession.task.ts`, `GuardLock.task.ts`, `Guard.rules.ts`, `RequestGuard.rules.ts`, `Graphql.rules.ts`, `CaptureHttp.task.ts`, `CaptureSession.task.ts`, `CaptureSocket.task.ts`, `Target.schema.ts`, and both own-app targets. Playwright 1.65.1's `BrowserContext.setOffline`, `CRNetworkManager._setOfflineForSession`, `APIRequestContext.fetch`, and `launchProcess` were read from the local bundle. The repo pins 1.65.2; that tarball was not in the cache. Effect 4.1.5's RPC JSON codec (`JSON.parse`, last key wins, a top-level array is a batch) was read the same way. The repo pins 4.2.0; that tarball was not in the cache. No request was sent. The window was not seen.

## Gaps

### A headed browser opens on the person's own X screen — Gap

`isXDisplay` is `/^:\d+(?:\.\d+)?$/` (`OwnedBrowser.task.ts:45`). `:0`, `:0.0` and `:1` pass. `launchDisplay` then sets `DISPLAY` to that value, drops `WAYLAND_DISPLAY`, and passes `--ozone-platform=x11` (`OwnedBrowser.task.ts:68-74`). It does not compare the name with the session's current `DISPLAY`. The caller's `XAUTHORITY` stays in the environment, so `:0` is the session's own X server, Xwayland included. `map capture` without the flag, and `map record` (`Record.command.ts:83-88`), both launch headed through this function. `--sign-in-on-screen` is not involved: `withVerifiedSession` already opens the recording browser with `onScreen: false` (`VerifiedSession.task.ts:123`).

Reproduction, headed, no flag, session `DISPLAY=:0` and `XAUTHORITY` pointing at the session cookie:

```ts
yield* launchDisplay({
  headless: false,
  onScreen: false,
  hiddenDisplay: O.some(":0"),
  env: { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":0", XAUTHORITY: "/home/person/.Xauthority", HOME: "/home/person" }
})
```

The result is `DISPLAY=:0`, no `WAYLAND_DISPLAY`, and `--ozone-platform=x11`. Chrome is asked to open on the screen the person is using. `:1` and `:0.0` are the same. A Wayland socket in `APP_MAP_HIDDEN_DISPLAY` (`wayland-0`, a path under the runtime directory) fails `isXDisplay` and the launch is refused. The display service's `:97` still passes.

Severity: blocks step 24.

Fix: refuse the hidden display when it equals the process's current `DISPLAY`, and when it is `:0`, `:0.0` or `:1`. Keep refusing a name that is not an X display. `LaunchDisplay.test.ts` should assert those three names are refused and that `:97` is unchanged.

## Cases

### The sixth review's four fixes

| Case | Verdict |
| --- | --- |
| `context.setOffline(false)`, a post, `setOffline(true)`, then install | Stopped. The wrapper marks `wentOnline` and rejects the call until a judge is set (`BrowserGuard.task.ts:476-484`). Playwright 1.65's server method is `setOffline(progress, offline)` with `true` meaning offline |
| Same context after the wrapper, `doUpdateOffline` or CDP `Network.emulateNetworkConditions` with `_options.offline` left `true` | Not reachable from the page. After `sealBrowser` returns, browser-level `Fetch` is already on and a request with no judge is failed |
| Second Playwright or DevTools context | Stopped. A target whose `browserContextId` is missing or not in `install.allowed` is closed before `Runtime.runIfWaitingForDebugger` (`BrowserGuard.task.ts:969-980`) |
| Worker `fetch` after the context is handed out | Held. `openOwnedBrowser` seals before it returns, so `Fetch` is on. Playwright still skips offline emulation when `workerFrame` is set; a worker that posted before `Fetch.enable` would not be pulled back. The blank startup page starts no worker |
| Sign-in host, unlisted POST, form POST, or a `Write` rule | Stopped (`RequestGuard.rules.ts:348-358`). A `Write` rule whose host is only a sign-in host fails to decode (`Target.schema.ts:372-378`) |
| Read already inside `context.request.fetch` when the landing check passes | The signal is passed through Playwright's timeout options, and 1.65's `_sendRequest` calls `request.destroy()` when that progress aborts. The body is written before the race settles, so a server fast enough to finish before the reset can still do the work. Not re-run |
| Startup page, missing `WebSocket` or `RTCPeerConnection` | Stopped. A missing core name fails the check (`BrowserGuard.task.ts:188`) |
| Startup page, `about:blank` or `data:` child frame | Stopped. Any `childFrames` entry fails the install (`BrowserGuard.task.ts:591-592`) |
| `guardBrowser` on a locked `chromium.launch` with no Playwright context | Stopped (`GuardLock.task.ts:443-446`). `launch` adds `--no-startup-window`, so the close is not retracting a page that already posted |

`setOffline` is wrapped on the server object and the property is not configurable. Going offline again does not clear `wentOnline`.

### The discriminator

The member rule's allow-list is `body.tag`, and the six values are the Api's queries. `exactlyAt` plus `outsideDiscriminator` requires one string from that list (`Guard.rules.ts:220-224`). An array or object at the path is refused. `application/json` arrays are refused before the rule (`RequestGuard.rules.ts:246`). `text/plain`, form and multipart are refused as an unsupported write (`RequestGuard.rules.ts:280-284`). A POST with a query string is refused the same way. A tag only in a header or only in the query is not the field the rule or the RPC codec reads.

| Case | Verdict |
| --- | --- |
| `tag: "DecideGroup"` with only listed fields | Stopped |
| `tag: "ImportReview"` | Passes, as the rule says |
| Duplicate `tag` keys, last key `ImportReview` | Both this guard and Effect's RPC codec use `JSON.parse`, which keeps the last key. The server runs `ImportReview`. The first key is not a second command. The HTTP path still forwards the original text; the socket path rejects a repeated key and re-encodes (`StrictJson.rules.ts:20-22`, `CaptureSocket.task.ts:70`) |
| Duplicate keys, last key `DecideGroup` | Stopped |
| `tag` a lookalike or a different case | Stopped. The comparison is exact, and the RPC tag match is exact, so the server does not run `DecideGroup` either |
| NDJSON, one line a query and one a command | Stopped. Every non-empty line is judged (`RequestGuard.rules.ts:262-268`) |
| JSON array of a query and a command | Stopped here. Effect's JSON codec would run both elements; `judgeBody` refuses an array |
| GraphQL batch with a mutation element | Stopped (`Graphql.rules.ts:175-186`) |
| `query ImportReview { ... }` plus `mutation ImportReview { ... }`, `operationName` the query | Stopped. `getOperationAST` without a name returns no operation when the document has two, and the name check then fails (`Graphql.rules.ts:128-131`) |
| Alias `read: createRecord` inside a `query` operation | Stopped when the field is not on `Query`: `G.validate` fails. A `query` operation that does validate is `pass` with no rule (`Graphql.rules.ts:154-158`), which is the matching the decision kept |
| `GET` of the member route with the tag in the query and no body | Forwarded as a read, before the discriminator (`RequestGuard.rules.ts:289`). The route accepts a call only as `POST` |

A `Read` rule with no `discriminator` can still carry any tag. Both shipped member rules have one. A command tag on those rules is refused. A body whose `tag` is an allowed query is that query: the handler is chosen by `tag`, and a command's other fields are unlisted.

### SignIn

The page cannot relabel a call. `sentBeforeRecording` trusts the rule's effect (`Guard.rules.ts:149-151`), and a `SignIn` call is released while `signingIn` is true on any host, not only a sign-in host. The schema forces a rule on a sign-in host to be `SignIn`; it does not force a `SignIn` rule to be the sign-in post or to live on a sign-in host (`Target.schema.ts:72-76` and `:372-378`). The shipped sign-in rule is `POST /api/auth/sign-in/email` with `body.email` and `body.password` only. An extra field is refused. An unlisted auth `POST` (a token route, a handoff, an organization switch) is refused while signing in and while recording. A `GET` of a session route passes as a read and does not commit an import.

### The display, besides `:0`

| Case | Verdict |
| --- | --- |
| `APP_MAP_HIDDEN_DISPLAY` unset, empty, `wayland-0`, or `host:0` | Stopped |
| `--sign-in-on-screen` on the recording browser | Stopped. The second launch is `open(false)` (`VerifiedSession.task.ts:123`). Headless wins over the flag (`OwnedBrowser.task.ts:69-70`) |
| Child of Chrome inheriting `WAYLAND_DISPLAY` | Stopped for a hidden or headless owned launch. Playwright's `env` option replaces the process environment, and Chromium's `amendEnvironment` returns that object. The sign-in browser with the flag is given the session environment on purpose |
| `map record` headed | Uses `launchDisplay`. It does not bypass the check; it is the `:0` case when the variable names the session display |
| `map test` | Headless in `TestConfig.task.ts:73`. It does not call `launchDisplay`, so its Chrome still inherits `WAYLAND_DISPLAY`. The command does not offer a headed run. Not opened |

## Verdict

Step 24 cannot close on `b6de2b4a`. The sixth review's write paths hold, and a command does not get through the member rule's tag list by a duplicate key, another content type, a query string, a batch, or a query operation that hides a mutation. A headed recording browser, and `map record`, still open on the person's own X screen when `APP_MAP_HIDDEN_DISPLAY` is `:0`, `:0.0` or `:1`.

## Needs Benjamin

Nothing needs Benjamin. The decision already says the recording browser stays on the hidden display, and the display service names `:97`.
