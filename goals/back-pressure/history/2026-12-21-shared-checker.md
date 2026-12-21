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
