---
type: History
title: "Two live Codex sessions received type errors from one server"
description: "On DankStation two sessions edited the same file. One temporary checker refused both invalid edits and accepted both corrected edits."
---

# Two sessions, one checker

On December 21, 2026 UTC, two Codex sessions on DankStation edited the same temporary TypeScript file in
the CLI help package. Both used the installed post-edit hook at `5fec8fc1f2`. The sessions were open together
and took turns editing the file. The [earlier measurement](2026-12-20-step-3-measurement.md) used manual clients.

Each session assigned a string to a number. Each received TS2322 at line 7, column 14. A refused edit stayed
on disk, so the second session could inspect the first edit before changing the string. The second session
corrected the value to 2 and the first changed it to 1. Both edits passed. The file was then removed.

## Edit records

The four rows in the clone's `beep/edit-hook.ndjson` have harness `codex`, route `Shared`, hook digest prefix
`af37e28bca` and server ID `196bba1c-8557-4892-ab16-19f1e91b899a`. Each refusal records one line from
the `types` check. The session column shows the first ten characters of the session hash.

| Time (UTC) | Session | Result | Call (ms) | Hook peak (bytes) |
| --- | --- | --- | ---: | ---: |
| 05:16:50.837 | 565e345c0f | Refused | 4486 | 186675200 |
| 05:17:20.837 | 6e24750c42 | Refused | 1475 | 218202112 |
| 05:17:29.515 | 6e24750c42 | Passed | 1190 | 222707712 |
| 05:17:56.300 | 565e345c0f | Passed | 1848 | 211066880 |

## Scope

The coordinating agent reused the [temporary 2 GiB limit](../../../explorations/check-selection/decisions/2026-12-20-retry-the-checker-under-two-gib.md)
for this measurement. The user service had swap disabled, a ten-minute lifetime and a private runtime directory.
Its cgroup peaked at 413,945,856 bytes. After the final edit the service was stopped and the socket was gone.
No permanent service was installed.

These four edits prove the two-session acceptance item. They cannot establish a permanent server ceiling,
parity with all package diagnostics, or the percentiles for a week of real edits.
