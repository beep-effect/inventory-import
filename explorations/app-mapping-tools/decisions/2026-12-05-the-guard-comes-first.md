---
type: Decision
title: "The guard comes first"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Enforce guard-first"
  - "Name it and keep the guard"
  - "Proxy in front of the browser"
recommended: "Enforce guard-first"
answer: "Enforce guard-first"
---

# The guard comes first

I chose; the agent recommended the same.

The [third independent review](../../../goals/app-mapping-tools/history/2026-12-05-trial-7-independent-review-3.md)
landed one write: a page already posting when the guard attached kept a request in flight, and closing the page did
not take it back.

- The guard installs with the context offline.
- It refuses to install if the browser already has any page or worker target. A target that appears while it installs
  closes the browser.
- Within this design, close what that review left open or unchecked: lock Playwright's private
  `_serverLauncher.launchServer`, and make `RTCPeerConnection`, `RTCDataChannel` and the like refusals in pages and
  workers.
