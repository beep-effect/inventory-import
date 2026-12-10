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
  it): a listener would replace that and end a run meant to outlive its terminal. (Only `nohup bun <entry>` leaves it
  so; `nohup bun run` does not: see kill test 5 below.)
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
  says. A process whose open paths refuse to be read is passed over, as
  [a later decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-leftovers-pass-over-what-refuses-while-no-hook-runs.md)
  says: the first run in `main` kept everything because process 1 and 76 of the user's own non-dumpable processes
  (the `op` shim, `ssh-agent`, `gpg-agent`, the session's `systemd`, MCP servers) refused. Nothing old is removed
  while any other pre-push hook runs: an old base folder stays empty all its hook's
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
| `nohup bun run beep ci preflight HEAD`, then SIGHUP (kill test 5) | It did not go on: the run ended cleanly with status 130, its lease removed. `bun run` clears an ignored SIGHUP before the CLI starts (the CLI's `SigIgn` has no bit for it), so the CLI takes the hangup as a request to stop. `nohup bun <file>` keeps the ignore. The sentence in `docs/publication.md` that said otherwise was mended with the guard. |

So a killed hook leaves no folder and no ref past the next start, and a hook that is told to stop leaves no process.
A hook killed outright leaves one step's processes running until that step ends, in a lease folder the next start may
sweep from under them. A guard beside each child, which ends it when its owner is gone, answers that with no process
mark: "A run killed outright: the guard", below.

Owed on the host: a preflight to its PASS line with a browser journey and the slow tests under the short `TMPDIR`
of the mend below (kill test 6).

## The mend: a short TMPDIR

The full preflight showed the risk kill test 6 names, a step earlier than expected. The steps' `TMPDIR` now leaves
the lease folder for a short folder of the lease's own, `<cache>/beep/t/<nonce>` (`<cache>` as for the lease home,
`<nonce>` the one the lease's name ends with), a real folder and not a link, so a tool that resolves `TMPDIR` gets the
short path too. The clones, the baseline and the base ref stay where they were; the `TOOLS` line names both folders.

- **Made with the lease.** The hook resolves the cache path and checks the UTF-8 byte length for the longest
  nonce and the PostgreSQL socket before creating anything. A path that is too long asks for a shorter disk
  `XDG_CACHE_HOME`. The hook still checks the temporary folder's mount separately from the lease home. It refuses an
  occupied nonce, records the local lease folder, writes the marker in a folder named for the full lease, then renames
  that folder into place as the short TMPDIR.
- **Removed with the lease.** Opens, releases and sweeps hold a SQLite writer lock on the same temporary root. The CLI
  process owns the lock, and the database stays in place when the lock is released. The sweep verifies the short
  folder's exact marker before renaming the folder to a path named for its full lease. A process that stops during
  recursive deletion leaves that path as proof of ownership even if deletion already removed the marker. The home
  folder still proves local ownership until the ref and confirmed matching TMPDIR are both gone.
- **A TMPDIR with no lease** is listed by `ci leftovers` as `TEMP` with its age, size and owner evidence. The sweep
  requires a decodable lease with a matching nonce and marker, or a staged folder named for that lease. With no lease
  folder in the machine-keyed home, an earlier boot remains a doubt. Unmarked nonce folders and symlinks are kept.

Nothing was run for the mend: no test, type check, law or hook, while the host measures. CI runs the new cases of
`PrePushLeases.test.ts` first. Not checked: the full preflight to its PASS line under the new `TMPDIR`. Tests cover
an occupied nonce, a tmpfs mount at the temporary root, the UTF-8 socket budget, simultaneous opens and sweeps,
and cleanup retry after a ref lock or an interrupted deletion.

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
5. `nohup bun run beep ci preflight HEAD &`, then close its terminal: the preflight goes on to its PASS line.
   The host showed this does not hold: `bun run` clears the ignored `SIGHUP` before the CLI starts (the CLI's
   `SigIgn` has no bit for it), so the CLI takes the hangup as `SIGTERM` and ends cleanly with status 130. Step 5 of
   "The guard, to show on the host" below, with `setsid`, replaces this test.
6. A preflight whose plan selects a browser journey and the slow tests passes with `~/.cache/beep/t/<nonce>`, the
   folder the `TOOLS` line names, as `TMPDIR`: a tool that binds a socket under `TMPDIR` (Chromium's
   `SingletonSocket`, the slow tests' PostgreSQL) fits there. (Under the lease's `tmp` it did not: see the table.)

## Initial implementation: a guard started after the workload

The host showed that a preflight whose CLI is killed with `SIGKILL` leaves the running step's processes for two
minutes and more, and the code says the same of `bun run check`'s turbo. A killed process runs no code, so a second
process now acts for it.

### What was built

- **A guard per guarded child.** `bun run beep guard`, a light group of the CLI that loads only the process table,
  the sender of signals and its command, is started by the CLI beside each child it guards: every child of the check
  runner (turbo, `check run -- <command>`) and every step of the hook (`runPrePushStep`). The hook's short helper
  calls (`git`, `du`, `find`, `--version`) are not guarded, and neither are its longer calls outside a step (below).
- **Its order.** The owner writes `GuardOrder` as flags: its own identity and the child's (pid and start ticks, so a
  reused pid is told apart), the child's stop signal (`SIGINT` for turbo, `SIGTERM` for a step) and its grace (20 and
  40 seconds, the ones the spawn sites already pass to `forceKillAfter`).
- **Its poll.** Every 2 seconds it reads the owner's stat and the table. While the owner lives it records the run:
  the child and every process found below a live recorded process by parent, kept when orphaned until proved gone.
  When the owner is proved dead it sends the stop signal to the child's group (only while a live recorded process
  still sits in it) or to the orphans left, waits the grace, then sends `SIGKILL` to the group and to each recorded
  process in three rounds 200 milliseconds apart. Each signal goes only to a process whose stat, re-read that moment,
  still has its recorded start and is not a zombie. It stops with status 0 once nothing of the run is left
  (`RunEnded`) or its rounds are spent (`KillsSent`), and fails with status 1 only when it cannot read its own stat at
  its start. A poll that cannot list `/proc` sends nothing: while the owner lives it waits for a poll that can, and
  once the grace is over it goes on to its kill rounds, which a blind poll still counts, so a guard that has begun
  to end a run always stops. An owner `/proc` cannot prove dead (hidepid) is waited on, never signalled for.
- **Its start.** The owner spawns it detached, in its own group, with `cwd` `/`, no standard streams, only `HOME` and
  `PATH` in its environment (none of the hook's variables), and unrefs its handle at once, so the spawner never
  signals its number after its exit. The guard's scope is forked first and the child's second from one sequential
  scope, which closes the child's first, so on a normal end or Ctrl-C the child is stopped with its grace while the
  guard still watches a live owner, then the owner ends the guard with `SIGTERM` if it is still running. A guard that
  ends early with a failure (a status, or a signal) is said in one line on standard error, naming the child's whole
  command, and the run goes on unguarded. A `/proc` that cannot read the owner's own stat is said once per process;
  a host with no `/proc` (not Linux) is said nothing.
- **The launcher as a second owner** ([the decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-guard-also-watches-the-bun-run-above-the-cli.md)).
  A person who kills "the check" usually kills the command they typed, the outer `bun run check` or `bun run beep ci
  preflight HEAD`, whose child is the CLI; the CLI then lives on. When the CLI's parent is a `bun run` (its program
  named `bun` or `bun.native` at any path, its first word that is not a flag `run`: `isBunRun`, over the parent's
  `/proc/<pid>/cmdline`), the owner stamps that launcher's identity once, as `RunGuard`'s layer is built: its stat is
  read before and after its command line with the same start and not a zombie, and the CLI's own stat, read again,
  still names it as parent. Every `GuardOrder` then carries it (`--launcher-pid`, `--launcher-start`). While it
  watches, the guard reads the launcher by its pid as it reads the owner, with no parent link, so a CLI given to pid 1
  or a subreaper when its launcher died is read the same. A live owner whose launcher is proved dead (gone, another
  start, a zombie) is sent `SIGTERM`, re-read that moment; then the guard waits the child's grace and 5 seconds more
  before its kill rounds. A launcher `/proc` cannot prove dead is waited on, and so is a dead launcher over an owner
  it cannot prove live. The launcher is never signalled, and the CLI is never sent `SIGKILL`. Stamping at the layer's
  build, not at each child, means a launcher killed during a preflight's clone or install is still found dead by the
  first step's guard, though the CLI has a new parent by then.
- **Why `SIGTERM` to the CLI, not the CLI's child.** The guard as first built ends the child itself; for a dead
  launcher that would leave the CLI alive to go on. In a draft push (`checkDraftSteps`) the CLI runs every step whatever
  the one before it did, then a baseline clone, an install and the failed steps again, each a new child; a new
  guard's watch would by then have found no `bun run` above the CLI and guarded nothing against it. `SIGTERM` is the
  CLI's normal interruption (`bin.main.ts`'s runtime turns it into an interrupt): its finalizers stop the child with
  its own signal and grace, end the guard, remove the lease folder and the ref, and nothing further starts, as at a
  Ctrl-C, which the host showed leaves nothing within 2 seconds. The guard's own kill rounds stay as the fallback for a
  CLI that does not end its run in the grace and the margin, so the worst case is about 27 seconds for turbo and 47
  for a step.
- **Where it is provided.** `RunGuard` is reached by `Effect.serviceOption`, and provided in the `check`, `ci` and
  `pr` groups and the whole tree; a group that does not provide it runs its children unguarded, as before.
- **The three mends.** The tmpfs refusal names the setting (`XDG_CACHE_HOME`) as its path, so the folder is said
  absolute or under `~/`; `docs/publication.md` and the comment in `bin.main.ts` say that `nohup bun run` does not
  keep the hangup ignored and that `setsid` lets a preflight outlive its terminal; and this section.

### What was not built

- **Lefthook and `git push` as owners.** The hook's CLI is started by lefthook (`env BEEP_GIT_PRE_PUSH=1 bun
  <script>`), not by a `bun run`, so it has no launcher: killing lefthook or `git push` leaves the hook's run to its
  end, as before. A hook step's own `bun run --silent beep check …` is the launcher of the step's inner CLI.
- **What the launcher leaves uncovered.** A launcher killed in the milliseconds before `RunGuard`'s layer is built; a
  `bun run` whose flag with a value comes before `run` (`bun --cwd apps run x`), not taken for one; a CLI that ignores
  or hangs on its `SIGTERM`, whose children the kill rounds end but which itself is left.
- **A guard for `laws` run alone.** Its turbo is not guarded; under a check it is a descendant the check's guard
  records.
- **What stays uncovered.** The milliseconds between a child's spawn and its guard's start; a guard itself killed; a
  process forked into a group of its own between a kill round's reading and its parent's `SIGKILL`; a daemon that
  double-forks into its own session before a poll sees it; the instant between a re-read and its `kill` (no
  `pidfd_send_signal` in Bun); a guard whose `/proc` cannot be listed from the owner's death on, which waits without
  sending anything until a poll can list it.
- **The hook's calls outside a step.** The clone's `bun install --frozen-lockfile` (a long call whose output streams
  to the terminal), `beep check profile` and the clone's `git` calls have no guard: a `kill -9` during one leaves that
  call to run to its end, as before.
- No process mark, no change to a `turbo.json` or a `package.json` script, and nothing that changes the environment
  a turbo task sees.

### What was not run

Nothing: no test, type check, law, hook or guard against real processes; nor were the launcher's tests (in
`RunGuard.test.ts` and `RunGuard.property.test.ts`) or the regenerated `docs/commands.md` checked. The new tests
(`packages/tooling/tool/cli/test/RunGuard.test.ts`, `RunGuard.property.test.ts`), the changed
`ProcessTable.test.ts`, `PrePushLeases.test.ts` and `CheckRunner.test.ts`, the type check, the laws, the reviewed-docs hashes and the
start-up budgets run first in CI. The guard's tests drive its poll over an in-memory process table, since the test
clock moves no real reading of `/proc`. The guard's memory and processor time are unmeasured until host step 1.

## The process group is owned at launch

Benjamin chose to hold #1206 until a real launcher-kill test covers a child that forks and is reparented between guard scans. The earlier implementation described above could lose the last observed member of a group. A later process-table read could show the numeric group again without establishing that it was still the same group.

The Linux supervisor leads the group before it starts the command. The command inherits that group. The supervisor's own continued membership gives it a stable target for a group signal, including children it never read from the process table. The real-process regression uses an unrelated process as a control. Passing that regression and measuring the supervisor against the host budget are separate checks.

## The guard, to show on the host

Run one at a time, under the pinned Node, from this branch merged with `main`; `ps -eo
pid,ppid,pgid,sid,etimes,rss,time,args` is the reading each time.

1. Start `bun run beep ci preflight HEAD`; while turbo runs, note each supervisor (`…/Guard/bin.main.ts`):
   its `pgid` equals its own pid, its parent is its owner, its `sid`, and its `rss` and `time` against the budget: at
   most 90 MB resident, 0.5 seconds of processor time to start, and 2 % of one core while watching. `kill -9` the CLI
   (`bin.main.ts ci preflight`). Within a minute no process of the run is left: the step, turbo, its tasks, the
   runner's guard, the step's guard. The next `bun run beep ci preflight HEAD` prints `CLEANED 1 leftovers of pushes
   whose process is gone: 1 folders, 1 refs`.
2. `bun run check`; while turbo runs, `kill -9` the outer `bun run check` (the CLI's parent, not the `bin.main.ts
   check` process). Within about 2 seconds the CLI takes a `SIGTERM` and stops as at a Ctrl-C; within a minute no
   CLI, turbo, Vitest worker or guard is left.
3. A `bun run check` to its end, and a preflight to its PASS line: no `guard` process is left a second after each
   ends.
4. Ctrl-C a preflight while turbo runs: as kill test 3, and no guard is left.
5. `setsid bun run beep ci preflight HEAD > preflight.log 2>&1 < /dev/null &` from a terminal, then close the
   terminal: the preflight goes on to its PASS line in the log.
6. While a guarded run goes, `ps` shows no `turbo daemon` or other process with its own session that started during
   it; if one did, write which, and whether the guard killed it at the end.

If a guard exceeds its budget, the figures are written here as a finding; the knob is the guard's watching interval
(5 seconds still keeps a step's worst case near 46 seconds).

## A killed check and a killed push on hosted Linux

On main `742e49ecc`, the observer sent SIGKILL to the outer `bun run check` while Turbo was running. It recorded five processes in that family before the signal and found zero survivors 60.16 seconds later. A real Git push through Lefthook reached preflight on the same revision against `0780a23ac`. The observer killed the lease owner while Turbo was running and found zero survivors after 60.11 seconds. It checked process start times across samples and looked for newly started Turbo, Vitest, workerd and guard processes across the runner. [Hosted job and process receipts](https://github.com/beep-effect/inventory-import/actions/runs/47525202651/job/145690123641)

The interrupted normal push left its lease with `checkout-742e49eccf93` inside and a base ref under `refs/beep/pre-push/`. The next hooked push reported one dead lease, two removed folders and one removed ref. The observer verified the old lease path and ref had disappeared and that the replacement lease had a different name. After an interrupt to the replacement, its lease and the pre-push refs were gone too. A normal push stores its base in the lease ref. Only a draft comparison creates a separate baseline checkout. [Observer and assertions](https://github.com/beep-effect/inventory-import/blob/a301de874284a1b2e4ba910bc0214e6c19605b41/.github/check-footprint-guard/measure.py)
