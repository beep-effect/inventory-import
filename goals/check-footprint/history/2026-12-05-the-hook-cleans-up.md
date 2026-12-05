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
  `/etc/machine-id` and the real path of the git common directory). It holds the clones (`checkout-<head12>`) and a
  draft's `baseline`. Its base ref is `refs/beep/pre-push/<lease>`. The hook prints
  `LEASE <name> in <folder> (<file system>)`, and its TOOLS line names the lease folder. As first built, its `tmp`
  folder was also the `TMPDIR` of `bun install` and of every step; the host showed that path is too long ("What the
  host showed"). Pull request 1149 merged with the install and the steps on the host's `TMPDIR`, and the mend below
  gives them a short folder of the lease's own.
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
the step that changes the caches waits on this one. The draft was made ready without the local preflight, as Benjamin
chose for every draft green on CI that night. The checks that stop early ran from this branch while the pull request
waited its turn in the merge queue, and the next section says what they showed; the step stays at `doing` until the
rest have run and what they showed is mended.

The full preflight then failed on the path of the lease's `tmp`, before the pull request had merged. Benjamin chose
that that pull request keeps the host's `TMPDIR` for the install and the steps, so that no known break lands, and that
the short folder of the hook's own comes after it as its own pull request
([the decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-hooks-steps-keep-the-hosts-tmpdir-until-the-short-folder.md)).
That change was read, not run: the changed `PrePushPlan.test.ts` runs in CI.

## What the host showed

Run on 2026-12-05 from this branch merged with `main`, one at a time, under the pinned Node.

| Check | Result |
| --- | --- |
| `bun run beep ci leftovers --legacy-in "$TMPDIR"` | 2 seconds. No dead lease; 45 leftovers of the hook before leases: 4 clones of 2.6 to 2.9 GiB, 20 base folders and 21 refs, one base folder not this repository's. One clone was 17 minutes old, left by a push of another session. Nothing was removed. |
| A cache on a tmpfs (kill test 4) | Refused in under a second, before any folder of the hook was made. The sentence names the folder by a path relative to the repository, a row of `../`: to mend. |
| SIGKILL after the `LEASE` line (kill test 1) | The listing showed the lease as DEAD, "no process … is running", with its folder (2.6 GiB) and its ref. The next preflight printed `CLEANED 1 leftovers of pushes whose process is gone: 1 folders, 1 refs`, and both were gone. |
| SIGHUP while turbo ran (kill test 2) | Within 2 seconds none of the run's 11 processes was left, and the lease folder and ref were gone without a sweep. The run ended with status 130 and recorded itself as interrupted. |
| SIGINT while turbo ran (kill test 3) | The same, within 2 seconds. |
| `bun run beep ci preflight HEAD`, run to its end (kill test 6) | Stopped after 18 minutes 11 seconds at `CI slow tests (1/2)`. Every step before it passed: the root laws, the CLI and catalog packages, the other workspaces, catalog web. `ScimPostgres.slow.test.ts` starts a PostgreSQL that listens only on a socket in a folder it makes under `TMPDIR`; under the lease's `tmp` (102 characters here) that socket's path was about 138 bytes, past the 107 a Unix socket's path may have, and the test failed with "Unknown error: undefined". Under the host's own `TMPDIR` the same path was about 70. The browser journeys after that step did not run. |
| SIGKILL while turbo ran | Not in the list below, and the one that showed something: 8 processes of the step that was running (its own group, turbo and turbo's tasks) went on after the owner was killed, for between 120 and 150 seconds, until the step's work ended. No later step started. The lease stayed for the next start's sweep. |
| `nohup bun run beep ci preflight HEAD`, then SIGHUP (kill test 5) | It did not go on: the run ended cleanly with status 130, its lease removed. `bun run` clears an ignored SIGHUP before the CLI starts (the CLI's `SigIgn` has no bit for it), so the CLI takes the hangup as a request to stop. `nohup bun <file>` keeps the ignore. The sentence in `docs/publication.md` that says otherwise is to mend. |

So a killed hook leaves no folder and no ref past the next start, and a hook that is told to stop leaves no process.
A hook killed outright leaves one step's processes running until that step ends, in a lease folder the next start may
sweep from under them. What ends them is owed, in a pull request of its own: a guard beside each child that ends it
when its owner is gone, with no process mark.

Owed on the host: a preflight to its PASS line with a browser journey and the slow tests under the short `TMPDIR`
of the mend below (kill test 6).

## The mend: a short TMPDIR

The full preflight showed the risk kill test 6 names, a step earlier than expected. The steps' `TMPDIR` now leaves
the lease folder for a short folder of the lease's own, `<cache>/beep/t/<nonce>` (`<cache>` as for the lease home,
`<nonce>` the one the lease's name ends with), a real folder and not a link, so a tool that resolves `TMPDIR` gets the
short path too. The clones, the baseline and the base ref stay where they were; the `TOOLS` line names both folders.

- **Made with the lease.** `open` makes `<cache>/beep/t`, then the nonce's folder not recursively, so a folder already
  there fails the open with a sentence naming it and is never taken over. Failing, not drawing another nonce: the
  nonce is drawn from 36^6 values, so a folder already there is almost never a chance clash and is worth a look, and
  nothing of the run is made yet. It writes `.beep-lease` with the lease's name. The tmpfs and ramfs refusal is read
  for this folder on its own, since a mount may lie between it and the lease home.
- **Removed with the lease.** The release removes it after the lease folder and its ref, each failure said. The
  sweep, for a lease it judged dead, removes `<cache>/beep/t/<that lease's decoded nonce>` only when `lstat` says it is
  a folder, `<cache>/beep/t` is a folder itself and not a link, and its `.beep-lease` (a file of at most 64 bytes)
  holds exactly that lease's name, with the same `removeFolder`; anything else is kept on a `KEPT` line. A live or
  doubted lease keeps it.
- **A TMPDIR with no lease** (a hook killed between the two removals, or between making the two) is listed by
  `ci leftovers` as `TEMP` with its age, size and the lease its `.beep-lease` names. The sweep removes it only when that
  file decodes as a lease name whose nonce is the folder's own name and `leaseVerdictOf` proves its owner gone, by a
  path built from the decoded nonce. Because `<cache>/beep/t` is shared by every repository and by machines sharing a
  home, that owner is judged as one with no folder in this machine's lease home: another boot is a doubt, not a death.
  A folder with no readable `.beep-lease`, or one that names no lease of its own name, is listed and never removed;
  a link there is a stray.
- **The length, as a test.** `tmpRootOf` and `tmpFolderOf`, which `open` builds the folder with, and `fitsUnixSocket`
  show that for a home of ordinary length the failing test's socket fits under the new folder and did not under the
  lease's `tmp`.

Nothing was run for the mend: no test, type check, law or hook, while the host measures. CI runs the new cases of
`PrePushLeases.test.ts` first. Not checked: the full preflight to its PASS line under the new `TMPDIR`. The cases of
a folder already there (a fixed seed draws the same nonce twice) and of a `TMPDIR` alone on a tmpfs have tests.

## What comes after the mend

- **The guard** above.
- The absolute path in the tmpfs refusal, and the true sentence on `nohup` in `docs/publication.md`.

## The kill test, to run on the host

1. `bun run beep ci preflight HEAD`; once its `LEASE` line is printed, `kill -9` its pid. `bun run beep ci leftovers`
   lists the lease as DEAD with its folder and ref. The next `bun run beep ci preflight HEAD` prints
   `CLEANED 1 leftovers of pushes whose process is gone: 2 folders, 1 refs` (the lease folder and its
   `~/.cache/beep/t/<nonce>`) and the lease is gone from `~/.cache/beep/pre-push/<repository>/`, from
   `~/.cache/beep/t/` and from `git for-each-ref refs/beep/pre-push/`.
2. Run preflight in a terminal and close the terminal (`kill -HUP` its pid) while turbo runs. Within 45 seconds no
   turbo or step of it is left (`ps -eo pid,pgid,args | grep turbo`), and the lease folder and ref are gone without a
   sweep.
3. Ctrl-C a preflight while turbo runs: turbo stops within 20 seconds, the lease is removed.
4. `XDG_CACHE_HOME=<a folder on a tmpfs> bun run beep ci preflight HEAD` stops before cloning with the sentence naming
   the tmpfs and `XDG_CACHE_HOME`.
5. `nohup bun run beep ci preflight HEAD &`, then close its terminal: the preflight goes on to its PASS line. (As
   written this does not hold: see the table.)
6. A preflight whose plan selects a browser journey and the slow tests passes with `~/.cache/beep/t/<nonce>`, the
   folder the `TOOLS` line names, as `TMPDIR`: a tool that binds a socket under `TMPDIR` (Chromium's
   `SingletonSocket`, the slow tests' PostgreSQL) fits there. (Under the lease's `tmp` it did not: see the table.)
