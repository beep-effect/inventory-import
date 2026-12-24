---
type: Decision
title: "The guard opens page sockets"
date: 2026-12-24
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Guard opens the sockets"
  - "Local proxy"
  - "Refuse all page sockets"
  - "Leave it documented"
recommended: "Guard opens the sockets"
answer: "Guard opens the sockets"
supersedes:
  - "explorations/app-mapping-tools/decisions/2026-12-05-the-guard-intercepts-every-browser-target#using Playwright routeWebSocket to refuse page sockets"
---

# The guard opens page sockets

Playwright's page socket mock can expose a real connection to page script. The page gets a stand-in with no
real connection inside it. The recorder opens each allowed socket itself, as it already does for page requests.
It judges the upgrade and messages and still records live status and GraphQL subscriptions.

This replaces only the page socket mechanism. Browser-wide interception and worker refusals stay in force.
[Capture carries named read sockets](2026-12-05-capture-carries-named-read-sockets.md) still applies.
This change ships in a separate pull request from the driver relay.
