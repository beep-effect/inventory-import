---
type: History
title: "The refresh asks for the restart and does not wait for it"
description: "The first refresh that restarted the real type server stopped it for 90 seconds, why the tests missed it, and what changed."
---

# The refresh asks for the restart and does not wait for it

[The step that restarts the type server](2026-12-29-the-refresh-restarts-the-checker.md) ran on the real service for the
first time on December 29, from `d4bd27f26b`. It left DankStation without type feedback for 90 seconds.

| Time (UTC) | What the journal shows |
| --- | --- |
| 14:17:33 | The refresh starts and moves the shared checkout to `d4bd27f26b` |
| 14:17:35 | The type server is stopped for the restart. Its start is queued and does not run |
| 14:19:05 | The refresh reaches its limit of 90 seconds and is ended. The type server starts in the same second |

**The cause.** The service's unit says `After=inventory-import-edit-hook.service`, so its start waits until the refresh
has ended. The refresh ran `systemctl --user try-restart`, which waits until the start is done. Each waited for the
other. No restart was put on record, so every later refresh would have done the same.

**The change.** The refresh now adds `--no-block`: it asks for the restart and ends, and the server starts after it. A
restart that systemd refuses to queue is still logged and tried again. A server that fails to start is no longer seen by
the refresh. The unit's own `Restart=on-failure` starts it again.

**Why the tests missed it.** Their stand-in for `systemctl` answered at once. It now fails a restart that is waited for.
The two forms were also run on DankStation with two throwaway units in the same order and a limit of 8 seconds. The
waiting form ended in a timeout after 8.0 seconds. The other ended after 1.0 second, with a new server process.

**Until this is live**, the `After=` line is taken out of the unit on DankStation, so that no refresh waits. The line
matters only when both units are queued at once.
