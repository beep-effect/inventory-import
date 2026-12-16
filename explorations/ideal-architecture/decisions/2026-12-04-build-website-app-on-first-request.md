---
type: Decision
title: Build the Website app on first request
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Build the app on first request
  - Only lazy-load the AI client
  - Investigate further first
recommended: Build the app on first request
answer: Build the app on first request
---

I chose what the agent recommended. Let the first request that reaches the Website Worker load and build the app. Share the result across requests in the same isolate.

On December 4, 16 of 134 preview deploys between 12:06 UTC and midnight failed Cloudflare's one-second startup CPU limit. The first failure was at 18:44 UTC. The Worker evaluated the seven API groups and their schemas, Drizzle tables and relations across eight tables, and the generated OpenRouter client, about 905 kB of emitted JavaScript. Effect also started building the router as soon as the entry called `toTracedServe`. Deferring the whole app keeps that work out of upload-time startup. The first API request pays for it.

[First failed run](https://github.com/beep-effect/inventory-import/actions/runs/47400666711)
