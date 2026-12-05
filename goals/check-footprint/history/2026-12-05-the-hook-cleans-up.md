---
type: History
title: The hook cleans up after itself
description: The part of step 2 that changes no cache, the pre-push hook's lease folder on disk, the sweep of dead leases at its start, `ci leftovers`, and the signals that end turbo and a step, with what was not built, what was not checked and the kill test still to run on the host.
date: 2026-12-05
---

# The hook cleans up after itself

This follows [the workflow-fingerprints law](2026-12-04-the-workflow-fingerprints-law.md), the first part of step 2,
and the push keepalive (`2026-12-04-the-push-keepalive.md`, which arrives with pull request 1130 and is not on this
branch). Step 2 stays at doing: its kill test is a measurement on the host, and it has not been run.

## What changed

- **A lease folder on disk.** `ci pre-push` and `ci preflight` work in `~/.cache/beep/pre-push/<repository>/<lease>/`
  (`$XDG_CACHE_HOME` replaces `~/.cache`; `<repository>` is the first 16 hex digits of the SHA-256 of the real path of
  the git common directory). It holds the clones (`checkout-<head12>`), a draft's `baseline` and `tmp`, the `TMPDIR`
  of `bun install` and of every step. Its base ref is `refs/beep/pre-push/<lease>`. The hook prints
  `LEASE <name> in <folder> (<file system>)`, and its TOOLS line names the lease folder.
- **The lease's name is its owner.** `<boot>-<pid namespace>-<pid>-<start ticks>-<nonce>`: the first eight hex digits
  of `/proc/sys/kernel/random/boot_id`, the inode of `/proc/self/ns/pid`, the pid, field 22 of its stat and six base-36
  random digits. A name that does not decode is never taken for a lease.
- **No lease on a tmpfs.** The file system of the nearest existing folder is read from `/proc/self/mountinfo` (a pure
  function: the longest mount point that holds the path on whole folder names); on a tmpfs or ramfs the hook stops
  before it makes the folder and says to set `XDG_CACHE_HOME` to a folder on disk.
- **The release.** The folder and the ref are removed when the hook's scope closes, on a pass, a failure or an
  interruption. `bin.main.ts` turns `SIGHUP` into `SIGTERM` so a closed terminal runs the finalizers too.
- **The sweep.** Each hook and preflight sweeps at its start and prints
  `CLEANED <n> leftovers of pushes whose process is gone: <f> folders, <r> refs`, then a `KEPT` line for each lease it
  could not judge. A lease is dead when it was made in another boot, when its pid is not in `/proc`, or when the pid
  started at another time. A lease of another PID namespace, or any lease when `/proc` cannot be read, is kept.
- **`bun run beep ci leftovers [--remove] [--legacy-in <dir>]…`.** It lists the leases (LIVE, DEAD, DOUBT), the
  entries that are no lease (STRAY, never removed), the folders the hook made before leases in `$TMPDIR`, `/tmp` and
  each `--legacy-in` folder (`beep-pre-push-*`, `beep-base-*`, `beep-baseline-*`: age, size, whether they are this
  repository's and whether a process works inside), the old `beep-base-*` refs and the pre-push hooks running. With
  `--remove` it sweeps the dead leases and deletes only the old folders and refs of this repository's hook that no
  process has open and that were not touched for two hours, as
  [the decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md)
  says. An old base folder and its ref also wait while any other pre-push hook runs: such a folder stays empty all
  its hook's life, so nothing inside it shows the hook is alive.
- **Signals.** `check run` starts turbo with `SIGINT` as its stop signal and sends `SIGKILL` to the group 20 seconds
  later; a hook step gets `SIGTERM`, then `SIGKILL` after 30 seconds.
- **The PASS line** says the minutes the check took and, over ten minutes, to run `git ls-remote <remote> <ref>`
  before pushing again if `git push` exits 141 or prints no ref update.

## What is not built, and why

- The kill test below: it is a measurement on the host, and the host was measuring when this was built.
- Anything that changes a cache (turbo's, bun's): the other part of step 2.
- No process mark, no scan of other processes' environments and no ORPHAN line: an owner is judged from the lease's
  name and `/proc` alone.
- A home shared with another machine (NFS) reads as another boot, so that machine's live leases would be judged
  dead. Not handled; nothing here is set up that way.

## What was checked, and what was not

Nothing was run: no test, type check, law or hook (Benjamin, 2026-12-04, while the host measures). The tests in
`packages/tooling/tool/cli/test/PrePushLeases.test.ts` (names, verdicts, the mount table, the sweep, the release, the
old folders' attribution), the changed `PrePushPlan.test.ts` and `CheckRecorder.test.ts`, the type check and the laws
run first in CI. Not verified: that writing to a closed terminal while the finalizers run after `SIGHUP` does not
stop them.

## The kill test, to run on the host

1. `bun run beep ci preflight HEAD`; once its `LEASE` line is printed, `kill -9` its pid. `bun run beep ci leftovers`
   lists the lease as DEAD with its folder and ref. The next `bun run beep ci preflight HEAD` prints
   `CLEANED 1 leftovers of pushes whose process is gone: 1 folders, 1 refs` and the lease is gone from
   `~/.cache/beep/pre-push/<repository>/` and from `git for-each-ref refs/beep/pre-push/`.
2. Run preflight in a terminal and close the terminal (`kill -HUP` its pid) while turbo runs. Within 30 seconds no
   turbo or step of it is left (`ps -eo pid,pgid,args | grep turbo`), and the lease folder and ref are gone without a
   sweep.
3. Ctrl-C a preflight while turbo runs: turbo stops within 20 seconds, the lease is removed.
4. `XDG_CACHE_HOME=<a folder on a tmpfs> bun run beep ci preflight HEAD` stops before cloning with the sentence naming
   the tmpfs and `XDG_CACHE_HOME`.
