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

## How each ended

Written at the close, on December 30.

- The client and the route ran together in every run of [the journey](2026-12-29-twenty-runs-of-the-feed-journey.md).
- Two relays at once can still end one as "Stopped (Superseded)". The journey runs one at a time. Tests cover two relays on
  one copy.
- A place in a replaced copy was refused with 409 through the proxy, once in each run.
- The Prepare screen was [seen in both states](2026-12-29-twenty-runs-of-the-feed-journey.md#what-was-read-on-screen).
- `offline-import-draft` runs the offline stack without the feed's setting and passed. It counts a feed request as unexpected.
