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

The first two origins used different ports on the same site. A second run used localhost for the frame and the numeric loopback address for the parent. Both labels appeared on screen, but the parent page's CDP listener received zero events. Listening on the cross-site frame itself returned both. The fixture now enables the frame listener before the guard releases its event-stream read and keeps the original same-site case.
The [HAR fixture](../../../packages/tooling/tool/app-map/test/Har.slow.test.ts) used a synthetic sign-in host and an app on two loopback ports. Chromium visited the app before recording began. While the recorder was active, the fixture submitted a form on the sign-in host, visited an excluded app route, then loaded an ordinary app response. The saved HAR contained the ordinary URL and response body. It omitted the earlier visit, the sign-in host, the excluded route, and all four private markers. The returned manifest contained one path and its SHA-256 matched an independent digest of the saved file. A second recording stopped partway and left only an explicitly incomplete HAR in its own directory.

The fixture placed the dedicated profile and browser artifacts under the user's external data folder and removed its own test directory on exit. The HAR uses Playwright's minimal mode with embedded content and an explicit list of recording hosts. An older target without that list can still be decoded. Recording requires at least one approved host. The full session's sign-in handoff, WebSocket evidence from the frame and both workers, journal reconciliation, and by-value scrub remain open.
