---
type: History
title: Running the shared checker on DankStation
description: The permanent user service, its memory limit and two replies from the same process.
---

# Running the shared checker on DankStation

On December 21 Benjamin [set the ceiling at 2 GiB](../../../explorations/check-selection/decisions/2026-12-21-limit-the-shared-type-checker-to-two-gib.md).
I enabled the systemd user unit `inventory-type-check.service` on DankStation. It runs
`bun run beep check type-server` from the edit hook's existing detached checkout.
The unit starts with the user manager. Its runtime directory and socket both had mode 0700.

The unit passed `systemd-analyze --user verify`. The running service reported a memory maximum of
2,147,483,648 bytes, zero swap, `OOMPolicy=stop` and `Restart=no`. When the checker stops, edit
checks continue without type feedback. Check its state with
`systemctl --user status inventory-type-check.service`. After resolving a memory problem, use
`systemctl --user start inventory-type-check.service` to restore feedback.

Two separate connections asked about the same bytes of
[TypeSocket](../../../packages/tooling/tool/cli/src/commands/Check/TypeSocket.task.ts) at
`10e66d71ef`. Both returned Clean and the same server identifier. The service reported a peak of
1,316,708,352 bytes after those requests. The [two-session trial](2026-12-21-step-3-live-sessions.md)
records the earlier edit refusals. The observation week remains open.

## Project switches on December 21

The original service later stopped at the 2 GiB limit. A fresh process using Bun's
`--smol` option also reached 2,147,483,648 bytes and stopped on the model story below.
The earlier CLI trial did not cover that workload.

I tested the asynchronous API of the repository's pinned `tsrs` compiler in the same user
unit on DankStation. A temporary runtime override changed only its working directory to the
branch based on `e8443c627e`. The service serialized requests and invalidated the project's
file cache before each answer. The first trial missed the browser test because the app's
default test project excludes it. The checker now reads the solution's direct project
references and finds the test in `tsconfig.test-web.json`.

I sent the checkout root, relative path and SHA-256 of each file over a fresh socket
connection, in table order twice. All eight replies were Clean from the same server
(identifier beginning `947b01a8`). The service stayed active and peaked at 1,238,675,456
bytes, including the compiler process.

| File | First reply in seconds | Second reply in seconds |
| --- | ---: | ---: |
| `packages/tooling/tool/cli/src/commands/Check/TypeSocket.task.ts` | 0.29 | 0.24 |
| `packages/catalog/host/src/CatalogTest.test-layer.ts` | 0.31 | 0.25 |
| `apps/model/test/SuggestionPass.story.test.ts` | 1.03 | 0.99 |
| `apps/inventory/test/web/Shell/session.test.ts` | 1.73 | 1.83 |

The two CLI test files `TypeServer.test.ts` and `TypeCheck.property.test.ts` passed all
15 tests. Fixtures checked error 2322 at line 2, column 14, a correction and a regression
in a dependency, concurrent questions from different checkouts, a stale digest and a
referenced browser project. The CLI package type check passed.

I removed the override and restarted the service in its usual detached checkout. The
2 GiB limit remained in force. These socket timings exclude the rest of the edit hook.
The seven-day observation still needs real edits with one hook version.

## Starting with the user manager

After the reboot at 06:21 CST the enabled service exited with status 127 at 06:22.
I reproduced the error in the detached checkout at `c9e6f3085c` with only `/usr/bin:/bin`
on the search path. The absolute Bun executable started the package script, which could
not find its second `bun` invocation. Running the CLI entry point directly printed help.

The user unit's `runtime-path.conf` now puts Bun 1.4.4 and Node 22.23.4 on its own
search path. The unit passed `systemd-analyze --user verify`. After starting it, two
connections for TypeSocket returned Clean from the same server (`8312265b`). Its peak
was 1,229,217,792 bytes. The 2 GiB limit, zero swap and stop policy are unchanged.
This verified a service start after the repair. Startup on the next login remains unobserved.

## The service stopped again on December 21

At 12:32:53 CST, six hours after the 06:31 start, the user manager reported
`Result=oom-kill` and a peak of 2,147,483,648 bytes. The permanent unit was using
the detached edit checkout. The temporary override for the compiler trial was
absent. The log does not identify the request that reached the limit.

The service stopped as configured. Edits could continue without shared type feedback.
The eight trial replies above establish the cost of those requests only. They do
not establish a full day of operation or the weekly 95th percentile.
