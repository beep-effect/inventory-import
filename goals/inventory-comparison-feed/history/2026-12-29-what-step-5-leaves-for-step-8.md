---
type: History
title: What step 5 leaves for step 8
description: "The cases of the local feed that no run or test has shown yet, for the journey to prove or to rule out."
---

# What step 5 leaves for step 8

Step 5 of the [plan](../PLAN.md#step-5-local-services-and-the-proxy) landed the local services, the relay and the Shape
proxy ([#2563](https://github.com/beep-effect/inventory-import/pull/2563)). Its review left these for
[step 8](../PLAN.md#step-8-the-journey-and-the-close).

- The browser's client and the server's route have never run together. The journey is the first time.
- Two relays at once can end one as "Stopped (Superseded)" although the copy is right. Run one at a time, or tell that
  outcome from a real stop.
- An old handle sent with a new generation through the proxy was not shown to answer 409.
- The Prepare screen was not seen while it checks the feed, nor after that check failed. A test covers its words.
- The offline stack without the feed's setting has no test.

`bun run beep app feed site` serves the rehearsal with the feed. The journey can build with the same `builtOffline`
of `OfflineBuild.task.ts`.
