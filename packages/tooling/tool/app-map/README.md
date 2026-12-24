# @beep/app-map

Capture a map of application screens with guarded browser requests.

## Use

With the workspace binaries on PATH, run `app-map --help` to inspect the available options.

## Boundaries

Scrub captured data before publication. Mapping fixtures belong to the application.

### Popup workers can be missing from a recording

Chrome can refuse a dedicated worker created in the same JavaScript turn as `window.open("about:blank")`.
The server can finish sending the script without the worker ever starting. A recording can therefore miss
the worker's activity even when the guard allowed its script request.

In [200 hosted trials](https://github.com/beep-effect/inventory-import/actions/runs/51588124956/job/159447139556)
on Chrome 159.0.8154.58, each setup ran 40 times. Chrome refused 8 scripts with the guard, 8 with the guard
and network tracing, 2 with plain Playwright, 1 with only target auto-attachment and 2 with only Fetch
interception. The guarded setups saw more failures (16 of 80 versus 5 of 120). We do not know why.
All 21 failures kept the same popup document. All 13 with network tracing reported
`net::ERR_BLOCKED_BY_RESPONSE` with `coep-frame-resource-needs-coep-header` before any worker target attached.
The eight untraced failures have no confirmed block reason.

In a [follow-up run](https://github.com/beep-effect/inventory-import/actions/runs/51590473075/job/159455128334),
37 of 40 same-turn trials returned a guarded reply. The other three matched that exact Chrome block reason.

One possible explanation for the same-turn COEP blocks is the timing of the popup's first navigation commit.
[Chromium's frame host](https://chromium.googlesource.com/chromium/src/+/159.0.8154.58/content/browser/renderer_host/render_frame_host_impl.cc)
sets the Cross-Origin Embedder Policy reporter at commit and gives the worker factory a weak reference to it.
[DedicatedWorkerHost::CheckCOEP](https://chromium.googlesource.com/chromium/src/+/159.0.8154.58/content/browser/worker_host/dedicated_worker_host.cc)
fails if the reference is missing or expired, even for this fixture without a policy header.
We did not instrument Chrome to verify that the reference was missing when these loads failed.

The follow-up also tried starting the worker after the served popup page signaled readiness. With the guard,
3 of 40 trials failed. Two requested the worker script and reported a load error without a recorded Chrome
reason. One timed out before requesting the script, so we cannot tell whether the page loaded or its signal
arrived. The cause of these failures is unknown. We have no evidence tying them to the first navigation
commit, and we have not measured this case without the guard.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../../docs/commands.md)
