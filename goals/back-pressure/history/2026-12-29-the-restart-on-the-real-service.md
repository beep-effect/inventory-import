---
type: History
title: "The restart on the real service"
description: "What the repaired refresh did to the shared type server on DankStation: two moves that left it running, one restart of 0.3 seconds, and what was not seen."
---

# The restart on the real service

The [repaired restart](2026-12-29-the-restart-does-not-wait.md) reached the shared checkout on DankStation at 15:11:47Z on
December 29, with `056a65d2f9`. The times are from the systemd journal, in UTC.

| Time | What happened | Server process |
| --- | --- | --- |
| 14:55:55 | A refresh moved the checkout to `4536b63a6d`, which changes nothing the server loads | 1048430, left alone |
| 15:11:47 | A refresh moved it to `056a65d2f9`, which changes nothing the server loads either | 1048430, left alone |
| 15:12:14.620 | A refresh asked for a restart, and the server was stopped | 1048430 ended |
| 15:12:14.646 | That refresh ended, 1.5 seconds after it began | none |
| 15:12:14.655 | The service started again | 3574216 |

The server's socket refused connections for 0.28 seconds, read about every 10 milliseconds. The unit had its
`After=inventory-import-edit-hook.service` line back, the line that made the first restart last 90 seconds. The new server
then refused a deliberate type error and passed the restored line.

**The restart was provoked.** No merge had changed a file the server loads, so the record of the last restart was moved
aside and the refresh was started by hand. It then acts as when a loaded file has changed. A merge that changes such a file
has been seen in [the tests](../../../packages/tooling/tool/cli/test/HookQuick.test.ts) only.
