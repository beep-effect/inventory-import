---
type: History
title: "Step 2: the push keepalive"
description: Why a push needs an SSH keepalive while its hook runs, the push lost without one and the four that landed with it, and what the install now writes, leaves alone and says.
date: 2026-12-04
---

# Step 2, the push keepalive

A `git push` over SSH opens its connection first, then runs the pre-push hook, and only then sends the commits. While
the hook runs, the connection is open and nothing crosses it. On 2026-12-04 the hook ran for 17 to 37 minutes a push.

## The evidence

- One push that day was dropped after its hook had passed: `git push` ended with exit 141 and nothing reached the
  remote. The hook's whole run was spent for nothing.
- With `ServerAliveInterval=30` (a keepalive message every 30 seconds), four of four pushes landed, each after a hook
  of 17 to 37 minutes.

Benjamin decided by dialog that the repository's install sets the keepalive
([the decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-install-sets-the-push-keepalive.md)).
The design's push probe (`ci push-probe`), which would have measured the drop first, is withdrawn: the keepalive was
decided directly.

## What the install does

`bun install` runs the root's `prepare` line, which ends in `bun run beep conflicts install`. Besides the merge
driver, that command now reads `core.sshCommand` from every configuration git reads for a push (the clone's, the
person's and the system's, with the files they include), and writes only in the clone's own, which every worktree of
the clone shares:

- not set: it writes `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6` and says so in its one line;
- set to exactly that: nothing to do, and the line says nothing of it;
- set to anything else, in any of them: it leaves the value as it is, and the line says what to add to it for the
  keepalive. A value set only for the person or the system is not shadowed by one written in the clone.

`GIT_SSH_COMMAND` in the environment still wins over the configured value. A `GIT_SSH` in the environment does not:
once the install has written `core.sshCommand`, git uses that instead. A `git config` that cannot read or write
the value is one sentence on standard error, never a failed install; outside a git clone the install says so and
writes nothing, as before.

What decides among the three readings is a pure function (`keepaliveStepOf` in
`packages/tooling/tool/cli/src/commands/Conflicts/Keepalive.schema.ts`) over a tagged union of the three steps, tested
case by case in `packages/tooling/tool/cli/test/Keepalive.test.ts`, with the install itself run in a clone the test
makes.

## Not checked here

No test ran on the workstation when this was written: CI runs them. The four pushes that landed carried the keepalive
before the install wrote it; no push is yet known to have gone through the value the install writes.

## A 25-minute hook followed by its remote ref update

On December 5, DankStation recorded hook run `mxa513wg-jnj58b` for `refs/heads/security-audit/review`.
It started at 08:15:38.752 UTC and passed at 08:40:47.636 UTC, **25m 8.884s** later. All 18 of its recorded steps
passed. GitHub's repository activity records creation of that branch at 08:40:49 UTC, with exactly the head in the
hook record, `f9a53fdb0dbe4604c7570904029b6eff9212ff1f`. The head contains the install change from #1130.
This verifies that the ref reached the remote after a hook longer than twenty minutes. The record does not identify
which SSH options the process inherited. [Branch activity](https://github.com/beep-effect/inventory-import/activity?ref=refs%2Fheads%2Fsecurity-audit%2Freview)
· [Published pull request](https://github.com/beep-effect/inventory-import/pull/1239)
