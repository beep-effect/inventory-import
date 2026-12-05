---
type: History
title: Own-app capture through the normal command
description: The capture command records a disposable Inventory worker's signed-in workspace once the API budget and the client's headers are the target's to name.
---

# Own-app capture through the normal command

`bun run beep map capture --target <file> --headless` ran against a disposable Inventory worker and recorded the
signed-in workspace. The worker ran in a loopback-only network namespace with a freshly migrated database and the
synthetic test accounts. A local server served the built client and passed `/api/v1/` reads through to the worker.
A bootstrap page on a second loopback port set the editor's session cookie and moved the browser to the app after
it loaded. Raw files stayed in the trial folder under `~/data-home/app-map/inventory/trials/`.

## What stopped the first runs

| Run | What happened | Cause | Change |
| --- | --- | --- | --- |
| 1 | The landing check timed out after the 30th request | Every request to `apiHost` counted against the 30-per-minute budget. The built client loads 34 scripts, styles and fonts from that host, so the next request waited a minute. | `Target.apiPaths`: path prefixes on the API host that count. Absent, every request counts, as before. Inventory's target names `/api/`. |
| 2 | One request refused, then the page failed to open | The bootstrap answered with a 302. The transport refuses redirects by design. | Trial only: the bootstrap page navigates by script after `load`. |
| 3, 4 | One request refused three times, which ended the session | The client sends `x-reader-time-zone` and `x-page-member`, which the transport's header list did not hold. | `Target.capture.requestHeaders`: the client's own header names. The schema refuses names that forward, rewrite, override a method, name a host or cookie, or frame a request. |

The refusals receipt names a refusal only by a hash of its kind and reason, so the reasons were recovered by hashing
each reason string in the source against the receipt.

## The passing run

- The reopened browser's check read `signedIn: true` with the landing surface "Inventory workspace".
- The HAR held 38 entries, all on the API host: the document, 34 assets, both import lists and one 404 from the
  telemetry status probe. The identity session route, a `denyRoutes` entry, was not recorded.
- The stream file was empty: the landing opens no event stream or socket.
- Each file's hash in the manifest matched its bytes, and `map scrub`, given the cookie values as secrets,
  completed.
- The refusals receipt was empty and the session was not stopped.

## Open

A real target's sign-in may answer with a redirect, or call hosts and paths the target denies. The transport refuses
both while the person signs in. The first real session will show whether the sign-in host needs call rules of its
own (the brief, step 5) or a sign-in phase with the transport detached.
