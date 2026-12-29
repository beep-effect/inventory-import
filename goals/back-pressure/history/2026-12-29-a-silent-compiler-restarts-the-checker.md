---
type: History
title: "A silent compiler restarts the shared type checker"
description: "Why a question may take 10 seconds, what an edit gets meanwhile, and how the service starts again after a failure."
---

# A silent compiler restarts the shared type checker

A compiler that ran but did not answer held up every later question until the service was restarted. The
[type server](../../../packages/tooling/tool/cli/src/commands/Check/TypeServer.command.ts) now gives the question, the
release of its project and the replacement of the compiler 10 seconds together. When they pass, it logs the reason and
ends with a failure. The service then starts a new server.

A compiler whose process ended had a similar effect. The server kept it, and no later question got a verdict. The server now
replaces it after the first question that fails.

## Why 10 seconds

| Measured on December 29 | Slowest |
| --- | --- |
| [731 trial questions](2026-12-29-the-checker-replaces-its-compiler.md) | 827 ms |
| First answer of a new compiler | under 600 ms |
| 1,502 recorded edits with a verdict, the wait for other questions included | 2,329 ms |

The edit hook stops waiting after 3.5 seconds, so the recorded edits cannot show a slower answer.

## What an edit gets

| The answer takes | What the person or agent editing sees |
| --- | --- |
| Up to 3.5 seconds | The type errors, or a passing check |
| Longer than 3.5 seconds | No type feedback, as when the server is not running. The other rules still judge the edit |
| Longer than 5 seconds | The same. The server closes the silent connection, which the hook has already left |
| 10 seconds | The same. The server ends, and questions that waited behind it get a closed connection |

No verdict is recorded in the last three cases, so none of them reads as a file without errors.

## The service

The unit's text is kept only on DankStation, in `~/.config/systemd/user/inventory-type-check.service`. It now has
`Restart=on-failure`, `RestartSec=2s` and a limit of 5 starts in 5 minutes. The 2 GiB limit and `OOMPolicy=stop` are
unchanged. After the fifth start in 5 minutes systemd leaves the service stopped, and
`systemctl --user reset-failed inventory-type-check.service` followed by a start brings it back.

| Trial on a transient unit | Result |
| --- | --- |
| This server with its compiler stopped by a signal | Two waiting clients got a closed connection after 5.0 seconds. The server ended after 10 seconds. A new one answered about 13 seconds after the signal |
| A process killed at a 64 MiB memory limit, 3 starts allowed | Restarted after each kill, then left stopped at the start limit |

The memory trial ran a small stand-in, not the type server.
