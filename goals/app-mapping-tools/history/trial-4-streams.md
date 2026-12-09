---
type: History
title: Trial 4, streaming capture
description: Trial 4 passed; every event and frame captured, both kinds of worker refused and the scrub check clean, on the workstation and on hosted CI.
---

# Trial 4, streaming capture

## Result

Passed, December 5. On the workstation every clause of the SPEC's box was shown on loopback fixtures, each in the
section named here:

- **Every event and frame captured.** The cross-site frame's two server-sent events in order, and the WebSocket
  subscription it sent and the reply it received; the server's own count agrees ("Saved HTTP and stream evidence").
- **Each worker's socket seen by the guard or the session refused.** Refused: a dedicated and a shared worker made
  while recording, and a dedicated worker present at start, each closed the browser and published no manifest
  ("Worker refusal").
- **The scrub check clean.** The HAR and JSONL went through `map scrub` as whole files; the synthetic credential
  and the signed socket URL's value were in neither output, in either copy Playwright kept ("Saved HTTP and stream
  evidence", "Verify the saved files before scrubbing").

On hosted CI the four slow tests that finish a HAR first timed out. On `main` at `f2888a7f0`
([run 47530071747](https://github.com/beep-effect/inventory-import/actions/runs/47530071747)) 7 of the 11 cases
passed; `Har.slow.test.ts`, `RecordedStreams.slow.test.ts`, `RecordedWrite.slow.test.ts` and the retained handoff did
not. [#1350](https://github.com/beep-effect/inventory-import/pull/1350) closes each HAR test's browser before its
loopback servers. At its head `abd5be074`
([run 47541832581](https://github.com/beep-effect/inventory-import/actions/runs/47541832581), job "Slow tests and
the data grid", turbo cache miss) all 11 cases passed: both streaming cases, the recorded streams, the recorded write,
both handoffs, the HAR boundary, the watchdog and the three worker refusals. #1350 merged as `e9deaa925`.

## How it went

December 5. The [stream fixture](../../../packages/tooling/tool/app-map/test/Streaming.slow.test.ts)
binds two HTTP servers to ephemeral ports on loopback. The frame reads an event stream from its own origin.
The test reads the two labels on screen and compares the CDP event data, in order, with the two labels the server sent.
Run `bun run --cwd packages/tooling/tool/app-map test:slow` with system Chromium installed.

The first two origins used different ports on the same site. A second run used localhost for the frame and the numeric loopback address for the parent. Both labels appeared on screen, but the parent page's CDP listener received zero events. Listening on the cross-site frame itself returned both. The fixture now enables the frame listener before the guard releases its event-stream read and keeps the original same-site case.
The [HAR fixture](../../../packages/tooling/tool/app-map/test/Har.slow.test.ts) used a synthetic sign-in host and an app on two loopback ports. Chromium visited the app before recording began. While the recorder was active, the fixture submitted a form on the sign-in host, visited an excluded app route, then loaded an ordinary app response. The saved HAR contained the ordinary URL and response body. It omitted the earlier visit, the sign-in host, the excluded route, and all four private markers. The returned manifest contained one path and its SHA-256 matched an independent digest of the saved file. A second recording stopped partway and left only an explicitly incomplete HAR in its own directory.

The fixture placed the dedicated profile and browser artifacts under the user's external data folder and removed its own test directory on exit. The HAR uses Playwright's minimal mode with embedded content and an explicit list of recording hosts. An older target without that list can still be decoded. Recording requires at least one approved host. The full session's sign-in handoff, WebSocket evidence from the frame and both workers, journal reconciliation, and by-value scrub remain open.

## Saved HTTP and stream evidence

The [recorded-stream fixture](../../../packages/tooling/tool/app-map/test/RecordedStreams.slow.test.ts) runs one observation against two loopback origins. The cross-site frame first receives an event on an excluded path, then reads two permitted events and opens a WebSocket. The fixture server received one subscription and sent a JSON reply. The raw JSONL contained the two permitted events in order, the sent subscription and the received reply. The excluded marker and its path were absent.

The HTTP archive contained the frame's event-stream URL. The recorder wrote both artifacts in one external run directory, then published their paths and SHA-256 values in a manifest. The test read back the manifest and independently hashed both files. An interrupted second run retained only the incomplete HAR and JSONL.

Playwright also placed a copy of the received socket frame inside the HAR. Initially the scrubber removed a nested credential from JSONL but left that second copy. The rerun fed the complete HAR and JSONL file to the scrubber and checked the resulting bundle for the synthetic credential and a signed socket URL value. Neither remained, and the ordinary reply was still readable.

The app-map typecheck and all four slow cases on this recording branch passed locally. This covers the cross-site frame. Dedicated and shared worker handling, and a guard-sent write compared with its server ledger, remain open for trial 4.

## One permitted create

The [write fixture](../../../packages/tooling/tool/app-map/test/RecordedWrite.slow.test.ts) clicks Create in Chromium. The fixture's route handler supplies the journal-generated name, checks the outgoing request with the target policy and sends it through Playwright with a five-second deadline, zero retries and zero redirects. At receipt the loopback server reads the journal file. It saw one POST and one pending entry with the exact name in the transmitted body. The browser displayed the server's 201 and JSON response, and the journal recorded its ID and version.

Playwright records a locally fulfilled browser route and its API transport separately. The recorder applies the same URL filter to both, omits locally fulfilled browser entries and retains the transport's requests and responses in the finished HAR. The fixture decoded exactly one POST and compared its URL, transmitted body, status and response body with the server ledger. The capture-exclusion fixture also checked an outbound API-context read of an excluded path. All five slow cases on this branch passed with local Chromium.

This closes the guard-sent write comparison on the loopback fixture. Dedicated and shared worker coverage and the full guarded capture command remain open.

## Verify the saved files before scrubbing

`bun run beep map scrub --target <target.json> --manifest <manifest.json>` reads the session's `{"secrets":[...]}` from stdin. It verifies the target, checks that both recorded files share a run directory inside the target's external raw folder, and hashes the bytes it will scrub. A copied manifest can refer back to the original files. The command decodes the HTTP archive and requires valid JSONL for the stream recording before emitting a bundle.

The cross-site browser fixture reopened its saved manifest and scrubbed the two files through this path. A separate CLI run on synthetic data printed a scrubbed bundle for the valid capture. A changed stream, malformed JSONL with a matching digest, and a manifest for another target each returned exit code 1 with empty stdout. These checks depend on the caller supplying the session's secret inventory.

## Worker refusal

The [worker fixture](../../../packages/tooling/tool/app-map/test/WorkerGuard.slow.test.ts) ran against local Chromium. In separate runs, a page created a dedicated worker and a shared worker while recording. Browser-level target discovery identified each type. Each run returned the worker-specific refusal, closed the persistent browser context, and left an incomplete HAR and JSONL with no published manifest. A third run started with an active dedicated worker. The recorder closed that browser before the observation callback ran or any artifact was written.

The recorder now uses the trial's refusal option for workers. These tests exercise ordinary worker creation and a pre-existing worker. They establish that the recorder withholds an incomplete observation. The trial 7 review of network enforcement has its own gate.

## Local inventory API

On December 5 the recorder read the running inventory application's public `GET /api/v1/openapi.json` using its shipped target on localhost:5173. The owned browser started offline, acquired the target lock and installed a route that released only that GET through the request policy and session pace. One recorded response had status 200. Its embedded body matched the browser response byte for byte (SHA-256 `7571572eeb2b8ffbfd2fff80082789f6386a615d97abd5e87f3717327a373a90`). It decoded as the Items API, OpenAPI 3.1.0, with 31 paths.

The capture manifest is at `~/data-home/app-map/inventory/raw/run-lBk0iI/manifest.json` on the trial workstation. An independent hash matched both originals. The HAR digest was `7083b86ce5279167b66ecd92f535176e08250e85edb82b631ffa6489c19b14ba`. The stream file was empty. The normal `beep map scrub --target ... --manifest ...` command verified the files and emitted a bundle that still contained the one response and all 31 paths. This was a public endpoint with a fresh profile. Authenticated workflows and generated shape comparisons have separate acceptance criteria.

After reconciling the session-owner and journal branches, all eleven app-map slow browser cases passed together, including both worker refusals, startup refusal, session handoff, watchdog death and the server-ledger comparison.
