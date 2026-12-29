---
type: History
title: "The refresh restarts the shared type checker when its code changed"
description: "Why the five-minute refresh compares what the type server loads instead of asking whether it moved the checkout, and what it leaves alone."
---

# The refresh restarts the shared type checker when its code changed

The type server keeps the code and the compiler it started with. A timer that restarted it every four hours also loaded
what had been merged since. The five-minute refresh does that now, so the timer is no longer needed for it. The last step
of the refresh, `bun run beep hook build --moved`, lists every file the server loads and compares their contents with
those of the last restart it made. When they differ it runs `systemctl --user try-restart inventory-type-check.service`
once. The step is in [BuildQuick.task.ts](../../../packages/tooling/tool/cli/src/commands/Hook/BuildQuick.task.ts).

## Why it does not ask whether the refresh moved the checkout

| Found on DankStation on December 29 | What a check of the move would miss |
| --- | --- |
| Each dependency install moves the shared checkout too. It moved it to `a8f2dddacb`, the merge that changed the type server, at 13:16:16Z, between two refreshes | That merge. The next refresh had nothing left to move |
| The shared checkout has no installed packages. The compiler and the `@beep` packages the server loads come from the primary clone | An install or a pull there |

The lockfile is not compared. It changes at the merge, before the install puts the new compiler in place. The version in
the installed packages is compared instead, the native compiler's included, so the restart follows the install.

## What it leaves alone

- A move that changes nothing the server loads restarts nothing.
- Without the service, with the service stopped, or with one that runs from another clone, the refresh does nothing.
- A restart that fails is logged. It stops neither the build nor the refresh, and the next refresh tries again.
- The first refresh with this code restarts the server once, because no earlier restart is on record.

Listing the files takes about 0.2 seconds and is done only when something changed. An edit that waits for its types at
that moment gets none, as when the server is down.

The hook's version is the same before and after this change. Neither of the two programs it is made from loads a changed
file.
