---
type: Decision
title: "The guard intercepts every browser target"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Browser-wide interception"
  - "Refuse workers and popups"
  - "Name the gap and continue"
recommended: "Browser-wide interception"
answer: "Browser-wide interception"
superseded_by:
  - "explorations/app-mapping-tools/decisions/2026-12-24-the-guard-opens-page-sockets#using Playwright routeWebSocket to refuse page sockets"
---

# The guard intercepts every browser target

I chose; the agent recommended the same.

The second independent review of trial 7 stored records through strings the page evaluates, which the allow-list
admits: a shared worker's POST, a dedicated worker's WebSocket, and a fetch from a `window.open("about:blank")` popup,
both at once and after a delay. None logged a refusal. With the spec check skipped, it also reached past the lock
through an `_innerFetch` saved before the guard was installed, the request context's `_channel.fetch`, Node's own
`fetch`, `page.exposeBinding`, and a context made from a DevTools session saved before the lock
([rereview](../../../goals/app-mapping-tools/history/2026-12-05-trial-7-independent-rereview.md)). The context's route saw
only its pages' requests, and the lock came after the spec module was loaded.

- The guard holds every request of the browser, not of a context. It attaches to the browser over the DevTools
  protocol and enables the Fetch domain for every request, so a page, a popup (`about:blank` included, now or later),
  a frame, and a dedicated, shared or service worker are held by the same policy before anything is sent. What the
  policy refuses is failed and logged as a refusal.
- Every new target is attached to before it runs. A worker's `WebSocket`, `WebSocketStream` and `WebTransport` are
  refused before its script starts: no DevTools domain can hold a socket's handshake or frames, so a worker may open
  no socket at all. A page's sockets are refused in the page by Playwright's `routeWebSocket`, popups and
  `about:blank` frames included.
- The guard fails closed. A target it cannot set up is closed, and the browser too if the target will not close. A
  page, frame or worker that was already running when the guard attached is closed (a page is replaced by a blank one
  first), because a document loaded before interception began is not held until it navigates. If the guard's session
  ends, the browser is closed.
- Playwright's own request route is not kept as a second layer. It saw a subset of what the browser now holds, and a
  request held by both deadlocked a popup's POST. The route's place goes to the lock below.
- The lock moves to the configuration. Playwright Test's runner, its loader and each worker load the configuration
  before they evaluate a spec module. Each of them now refuses Node's own network, locks every Playwright object's
  class as it is made (`exposeBinding` and `exposeFunction` included), refuses the channel messages that would send
  past the guard, and keeps the server side of Playwright's connection for the guard alone. No spec module can hold a
  reference from before the lock.
- One pace budget covers the whole browser, not each context, so a new context does not reset it.
- `map record` gets the same interception through its read guard, and `map capture` adopts it with its own judge.

This adds to the allow-list decision
([2026-12-05-map-test-specs-use-an-allow-list](2026-12-05-map-test-specs-use-an-allow-list.md)): the spec check is
unchanged, and the browser, not the context's route, is now what holds an evaluated page's requests.
