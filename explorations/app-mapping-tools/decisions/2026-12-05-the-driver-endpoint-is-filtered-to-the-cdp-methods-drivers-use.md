---
type: Decision
title: "The driver endpoint is filtered to the CDP methods drivers use"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Filter the CDP endpoint"
  - "Guard as a local proxy"
  - "Own app only for now"
recommended: "Filter the CDP endpoint"
answer: "Filter the CDP endpoint"
decides: goals/app-mapping-tools#10
---

# The driver endpoint is filtered to the CDP methods drivers use

Trial 1 showed that with a driver attached to `map capture`'s debugging endpoint, `Network.loadNetworkResource`
fetched a `.map` URL that the guard never saw. Pages and contexts the driver opened stayed guarded. Chrome's own
`/favicon.ico` fetch also passed the guard now and then, with or without a driver.

I chose; the agent recommended the same. A driver reaches the browser only through a loopback relay that passes the
CDP methods drivers use and refuses every other, `Network.loadNetworkResource` among them; a refused method ends the
session as other refusals do. The favicon fetch is fixed on its own and recorded. The local proxy stays the brief's
fallback if the relay cannot hold.
