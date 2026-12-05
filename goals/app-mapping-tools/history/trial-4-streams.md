---
type: History
title: Trial 4, streaming capture
description: The observed event stream from a loopback frame and the evidence still required to close the trial.
---

# Trial 4, streaming capture

Partial, December 5. The [stream fixture](../../../packages/tooling/tool/app-map/test/Streaming.slow.test.ts)
binds two HTTP servers to ephemeral ports on loopback. The frame reads an event stream from its own origin.
The test reads the two labels on screen and compares the CDP event data, in order, with the two labels the server sent.
Run `bun run --cwd packages/tooling/tool/app-map test:slow` with system Chromium installed.

The two origins have different ports on the same site. This observation covers that frame and its two SSE messages.
The full capture's HAR, cross-site frame and WebSocket evidence, both workers, journal reconciliation and by-value
scrub remain open.
