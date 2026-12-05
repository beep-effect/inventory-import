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
  (`$XDG_CACHE_HOME` replaces `~/.cache`; `<repository>` is the first 16 hex digits of the SHA-256 of
  `/etc/machine-id` and the real path of the git common directory). It holds the clones (`checkout-<head12>`), a
  draft's `baseline` and `tmp`, the `TMPDIR` of `bun install` and of every step. Its base ref is
  `refs/beep/pre-push/<lease>`. The hook prints `LEASE <name> in <folder> (<file system>)`, and its TOOLS line names
  the lease folder.
- **The lease's name is its owner.** `<boot>-<pid namespace>-<pid>-<start ticks>-<nonce>`: the first eight hex digits
  of `/proc/sys/kernel/random/boot_id`, the inode of `/proc/self/ns/pid`, the pid, field 22 of its stat and one to seven
  base-36 random digits. A name that does not decode is never taken for a lease.
- **No lease on a tmpfs.** The file system of the nearest existing folder is read from `/proc/self/mountinfo` (a pure
  function: the longest mount point that holds the path on whole folder names); on a tmpfs or ramfs the hook stops
  before it makes the folder and says to set `XDG_CACHE_HOME` to a folder on disk.
- **The release.** The folder and the ref are removed when the hook's scope closes, on a pass, a failure or an
  interruption. For `ci`, `check` and `pr`, `bin.main.ts` turns `SIGHUP` into `SIGTERM` so a closed terminal runs the
  finalizers too, unless the process ignores `SIGHUP` (bit 0 of `SigIgn` in its `/proc` status, as `nohup` leaves
  it): a listener would replace that and end a run meant to outlive its terminal.
- **The sweep.** Each hook and preflight sweeps at its start and prints
  `CLEANED <n> leftovers of pushes whose process is gone: <f> folders, <r> refs`, then a `KEPT` line naming each lease
  it could not judge and each folder or ref it could not remove. A lease is dead when its folder is in this machine's
  lease home and it was made in an earlier boot, when its pid is not in `/proc`, or when the pid started at another
  time. A pid is proved missing only where `/proc` lists every user's processes: under `hidepid` another user's
  process is missing while it runs, so no pid is proved gone there. A lease of another PID namespace, a lease of
  another boot with no folder in this machine's home (another machine's, sharing the repository or the home), any
  lease when `/proc` cannot be read, and any lease when `/proc`'s `self` names another pid than this process's (a
  `/proc` of another namespace), is kept. The sweep and
  `ci leftovers` read a lease home on a tmpfs without refusing or making it; only a push refuses one.
- **`bun run beep ci leftovers [--remove] [--legacy-in <dir>]…`.** It lists the leases (LIVE, DEAD, DOUBT), the
  entries that are no lease (STRAY, never removed), the folders the hook made before leases in `$TMPDIR`, `/tmp` and
  each `--legacy-in` folder (`beep-pre-push-*`, `beep-base-*`, `beep-baseline-*`: age, size, whether they are this
  repository's and whether a process works inside), the old `beep-base-*` refs and the pre-push hooks running. With
  `--remove` it sweeps the dead leases and deletes only the old folders and refs of this repository's hook that no
  process has open and that were not touched for two hours: nothing inside the folder, walked whole with `find`,
  changed in the last two hours, since a running check writes deep inside a clone without moving its top folders'
  times. That is as
  [the decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md)
  says. Nothing old is removed while any other pre-push hook runs: an old base folder stays empty all its hook's
  life, and an old checkout is idle while its draft's baseline runs. `pr ready` counts as a hook, since it runs the
  same checks. Nothing is removed at all where the processes cannot be read, or from inside a PID namespace of its
  own (a container or a sandbox, whose `/proc` lists only its own processes), since none is then proved out of use. A checkout is this repository's only when its own
  alternates name this repository's objects; only a baseline may reach them through one more folder, and that folder
  must be one of the hook's checkouts.
- **Signals.** `check run` starts turbo with `SIGINT` as its stop signal and sends `SIGKILL` to the group 20 seconds
  later; a hook step gets `SIGTERM`, then `SIGKILL` after 40 seconds, the
  design's grace for a step.
- **The PASS line** says the minutes the check took and, over ten minutes, to run `git ls-remote <remote> <ref>`
  before pushing again if `git push` exits 141 or prints no ref update.

## What is not built, and why

- The kill test below: it is a measurement on the host, and the host was measuring when this was built.
- Anything that changes a cache (turbo's, bun's): the other part of step 2.
- No process mark, no scan of other processes' environments and no ORPHAN line: an owner is judged from the lease's
  name and `/proc` alone.
- A hook in another time namespace (`unshare --time`) reads start times shifted by its boot-time offset, so its live
  lease could read as a reused pid to a hook outside it. Not handled; nothing here runs hooks that way.
- The other running hooks are found by their command lines, and the parents of a live lease's owner (`bun run beep`,
  Lefthook's script) count as running hooks, so `--remove` takes no old folder while any push runs.

## What was checked, and what was not

Nothing was run: no test, type check, law or hook (Benjamin, 2026-12-04, while the host measures). The tests in
`packages/tooling/tool/cli/test/PrePushLeases.test.ts` (names, verdicts, the mount table, the sweep, the release, the
old folders' attribution), the changed `PrePushPlan.test.ts` and `CheckRecorder.test.ts`, the type check and the laws
run first in CI. Not verified: that writing to a closed terminal while the finalizers run after `SIGHUP` does not
stop them.

CI then passed, the 23 cases of `PrePushLeases.test.ts` among them. CI never runs the hook. Benjamin first chose that
the pull request merge only after the checks below had run on the host, then that it merge on CI with those checks
following at once, their fixes in a pull request of their own
([the decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-hook-clean-up-merges-before-its-host-checks.md)):
the step that changes the caches waits on this one. Nothing of it ran on the host before the merge: the draft was
made ready without the local preflight, as Benjamin chose for every draft green on CI that night. The new code's
first real run is the first of the checks below, and the step stays at `doing` until they have passed.

## The kill test, to run on the host

1. `bun run beep ci preflight HEAD`; once its `LEASE` line is printed, `kill -9` its pid. `bun run beep ci leftovers`
   lists the lease as DEAD with its folder and ref. The next `bun run beep ci preflight HEAD` prints
   `CLEANED 1 leftovers of pushes whose process is gone: 1 folders, 1 refs` and the lease is gone from
   `~/.cache/beep/pre-push/<repository>/` and from `git for-each-ref refs/beep/pre-push/`.
2. Run preflight in a terminal and close the terminal (`kill -HUP` its pid) while turbo runs. Within 45 seconds no
   turbo or step of it is left (`ps -eo pid,pgid,args | grep turbo`), and the lease folder and ref are gone without a
   sweep.
3. Ctrl-C a preflight while turbo runs: turbo stops within 20 seconds, the lease is removed.
4. `XDG_CACHE_HOME=<a folder on a tmpfs> bun run beep ci preflight HEAD` stops before cloning with the sentence naming
   the tmpfs and `XDG_CACHE_HOME`.
5. `nohup bun run beep ci preflight HEAD &`, then close its terminal: the preflight goes on to its PASS line.
6. A preflight whose plan selects a browser journey passes with the lease's `tmp` as `TMPDIR`. That folder's path is
   about 104 characters on this host, against 108 for a Unix socket's path, so a tool that binds a socket under
   `TMPDIR` (Chromium's `SingletonSocket` among them) may fail there where it passed under a shorter one. If one
   does, the lease's `tmp` moves to a short folder of its own before step 2 is done.
