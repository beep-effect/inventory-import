---
type: History
title: Session lock and browser lifetime experiment
description: A competing lock and an abrupt owner exit exercised on an isolated local Chromium profile.
---

# Session lock and browser lifetime

On December 5 a Bun process opened a persistent Playwright context on a fresh profile under the external fixture directory. Its launcher used util-linux flock with a nonblocking exclusive lock. The flock parent held the descriptor while Chrome ran. Chrome opened a blank page. The trial collected the browser PID from CDP and verified that the process command line contained the unique fixture profile. It recorded the Linux start tick and opened a pidfd before interrupting the owner.

A second flock process tried the same path while the browser was open and exited with status 1. After SIGKILL to the Bun owner, the browser pidfd became readable within the ten-second observation window. A new process then acquired the same lock. The fixture removed its temporary profile, launcher and lock.

This experiment used the installed Chrome and Playwright's own browser transport. The production capture command still needs to acquire the target lock, persist and check owner identities, handle an interrupted startup, and run the watchdog test through its normal entry point. The experiment leaves the watchdog acceptance box open.
