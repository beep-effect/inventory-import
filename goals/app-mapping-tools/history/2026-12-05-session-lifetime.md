---
type: History
title: Session lock and browser lifetime experiment
description: A competing lock and an abrupt owner exit exercised on an isolated local Chromium profile.
---

# Session lock and browser lifetime

On December 5 a Bun process opened a persistent Playwright context on a fresh profile under the external fixture directory. Its launcher used util-linux flock with a nonblocking exclusive lock. The flock parent held the descriptor while Chrome ran. Chrome opened a blank page. The trial collected the browser PID from CDP and verified that the process command line contained the unique fixture profile. It recorded the Linux start tick and opened a pidfd before interrupting the owner.

A second flock process tried the same path while the browser was open and exited with status 1. After SIGKILL to the Bun owner, the browser pidfd became readable within the ten-second observation window. A new process then acquired the same lock. The fixture removed its temporary profile, launcher and lock.

This experiment used the installed Chrome and Playwright's own browser transport. The production capture command still needs to acquire the target lock, persist and check owner identities, handle an interrupted startup, and run the watchdog test through its normal entry point. The experiment leaves the watchdog acceptance box open.

## Capture command and automated proof

The [watchdog test](../../../packages/tooling/tool/app-map/test/Watchdog.slow.test.ts) now launches the package CLI's `capture check-owner` command on Linux. The command holds a kernel lock for the target and atomically publishes a receipt with the boot ID, the owner and browser PIDs, and their start ticks. It uses an offline Chrome context and a temporary profile. The streaming and HAR fixtures open their contexts through the same owner.

The test verified the receipt against the live browser's command line and start tick, then ran a second command against the same target. The contender exited unsuccessfully. The test sent SIGKILL to the owner PID alone, observed the registered browser cease to be live, and verified a new command could acquire and release the lock. A separate run through `bun run beep map capture check-owner` closed on a newline, removed its temporary profile and removed its ownership receipt. Four slow browser cases passed across three files.

An interrupted launch without a recorded browser identity keeps the receipt for inspection. This exercise covers browser lifetime and lock recovery. The full network guard, recording handoff and record journal still have their own acceptance criteria.

## Recording after a profile restart

The [session handoff fixture](../../../packages/tooling/tool/app-map/test/SessionHandoff.slow.test.ts) used a loopback server that issued a persistent HTTP-only cookie. Both Chrome launches began offline. The fixture installed its loopback request policy before enabling network access on each launch. The first browser completed sign-in and closed. The second acquired the lock and opened the same profile. A landing-page check determined whether recording could start.

With the cookie accepted, the saved HAR contained the later catalog visit and omitted the sign-in and landing checks. When the server revoked the session, the second browser displayed the signed-out page. The recorder never ran. Both outcomes left a receipt in the external run folder with only the UTC check time, signed-in status and landing surface label. All six slow browser cases on the session ownership branch passed locally.

The [first real session decision](../../../explorations/app-mapping-tools/decisions/2026-12-04-the-session-check-waits-for-the-first-real-session.md) still applies. The loopback results exercise the handoff and its failure behavior. The target's own sign-in and driver compatibility remain to be checked at that first session.

The handoff shares one request budget across both browsers. The admission tests set a two-request rolling-minute limit and released reads at seconds 0, 30, 60 and 90. While reads waited, an unrelated host, a refusal and a separate agent action proceeded. A second test verified three seconds between action starts while an API read used its own budget. The two-origin browser fixture now uses this admission code for ordinary reads. The handoff fixture observed the second browser's landing request count include traffic from the first.

The [own-app capture](2026-12-05-own-app-capture.md) carries the session through the normal capture command against a disposable Inventory worker.
