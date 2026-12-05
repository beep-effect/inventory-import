---
type: Reference
title: Publishing and diagnosing CI
description: How to check the proposed merge before publishing, read the result, and publish an explicit draft against a failing main.
---

# Publishing and diagnosing CI

Run `bun install --frozen-lockfile` in each checkout. Bun's prepare step applies the compiler patches, registers the documentation hooks, and installs the pinned Lefthook pre-push adapter. Use the Bun and Node versions in `.bun-version` and `.tool-versions`. Install ripgrep, Chromium or Chrome, and the Java version in the ontology's ROBOT lock for the checks that need them.

Run `bun run check:changed` before a commit. Checks need no slot.

### Push a feature branch

Agents can push their own feature branch and open its pull request without asking. Run `bun run beep push` from
the branch you own. It checks the push URL and sends only the checked-out feature branch to the branch of the
same name on `origin`. It sets upstream and prints the commit GitHub reports. If the remote branch has work
your checkout lacks, fetch and merge it before trying again. When hosted CI is the authorized check, use
`bun run beep push --no-verify` to skip the local pre-push hook.

### First push from a fresh HTTPS clone

For a fresh GitHub HTTPS clone, check `gh auth status` for repository write access and run `gh auth setup-git`
to configure the credential helper. This also recovers an HTTPS push that says `could not read Username`.
People can run `git push -u origin <branch>` directly. Write the Markdown body file before running
`bun run beep pr open`.

The hook covers the workstation `bun run check` tasks and the locally reproducible work selected by PR CI. It uses the commits and destination refs Git sends, including raw commit IDs, branches other than the one checked out, and pushes with several feature branches. It fetches `main` from the actual push destination. The pinned base applies to that push even if main advances during the run. The current-main check at merge still applies: `main`'s merge queue runs CI on the head merged with the `main` there is then, before it lands.

A push over SSH opens its connection before the hook runs and holds it open and silent until the hook ends, so the connection needs a keepalive or it can be dropped after a passing hook. `bun install` sets one: `bun run beep conflicts install` writes `core.sshCommand` as `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6` in the clone's configuration, which its worktrees share. A `core.sshCommand` already set, in the clone or in the person's or the system's git configuration, is left as it is, and the install says what to add to it. `GIT_SSH_COMMAND` in the environment still wins over both; a `GIT_SSH` in the environment no longer applies once the install has written the value, since `core.sshCommand` outranks it.

Run `bun run beep ci preflight HEAD` to diagnose a failed push, or supply the ref that failed. The command builds the prospective merge in a temporary clone with its own index, configuration and frozen install. A conflict, tool or install failure, unknown workflow revision, or failed check stops publication. The receipt names the head, base and tree. CI selection comes from `beep check profile` on that tree. Local Turbo replays appear in the task output and are scoped to that run. A later invocation builds a fresh receipt. A passing push ends on its PASS line with the minutes it took; when the check took over ten minutes, the line also says to run `git ls-remote <remote> <ref>` before pushing again if `git push` then exits 141 or prints no ref update, since the push may have been lost on its way to the remote.

### Where the hook works, and what it leaves

The hook and preflight work in a lease folder, `~/.cache/beep/pre-push/<repository>/<lease>/` (`$XDG_CACHE_HOME` replaces `~/.cache`), named on their `LEASE` line. It holds the clones and the baseline of a draft, and its base ref is `refs/beep/pre-push/<lease>`. The `TMPDIR` of the install and of every step is a folder of the lease's own outside it, `~/.cache/beep/t/<nonce>`, named by the nonce of at most six characters the lease's name ends with, and named on the `TOOLS` line. It is short because a step may bind a Unix socket in a folder it makes under `TMPDIR`, and a socket's path is at most 107 bytes: a slow test's PostgreSQL socket under the lease folder was about 138 bytes and failed, and is about 70 here for a home of ordinary length. The hook makes it where no folder of that name is, and stops, naming it, if one is there; it holds one file, `.beep-lease`, with the lease's name. The lease's name spells its owner: the boot, the PID namespace, the pid and the time the process started. The folder, the ref and the `TMPDIR` are removed when the hook ends, passing, failing, interrupted (Ctrl-C, `SIGTERM`) or hung up (`SIGHUP`, a closed terminal). Under `nohup bun run beep …` the hangup is not ignored, since `bun run` clears it before the CLI starts, so the run ends cleanly as for Ctrl-C (status 130). To let a preflight outlive its terminal, start it in a session of its own with its output in a file, `setsid bun run beep ci preflight HEAD > preflight.log 2>&1 < /dev/null &` (a process with no controlling terminal is sent no hangup when a terminal closes). The hook refuses a lease folder or a `TMPDIR` on a tmpfs or ramfs, where every clone and temporary file would be held in memory: set `XDG_CACHE_HOME` to a folder on disk.

A hook killed with `SIGKILL`, or a host that lost power, leaves its lease. The next hook or preflight sweeps such leases at its start and says so (`CLEANED <n> leftovers of pushes whose process is gone: <f> folders, <r> refs`). A lease is removed only when its owner is proved gone: its pid is not in `/proc` (never proved where `/proc` is mounted with `hidepid`), the pid now belongs to a process that started at another time, or the lease was made in an earlier boot of this machine. The `<repository>` folder's name holds this machine's `/etc/machine-id`, so machines sharing a home keep their leases apart, and a lease of another boot with no folder in this machine's lease folder may be another machine's and is kept. A lease of another PID namespace, or any lease when `/proc` cannot be read or is another namespace's, is kept; each lease kept or not removed is named on its own `KEPT` line. A dead lease's `TMPDIR` goes with it only when it and `~/.cache/beep/t` are folders, not links, and its `.beep-lease` holds exactly that lease's name; anything else there is kept and named on a `KEPT` line. A `TMPDIR` whose lease is already gone (a hook killed between the two removals, or between making the two) is removed only when its `.beep-lease` names a lease whose nonce is the folder's name and whose owner is proved gone. Since `~/.cache/beep/t` is shared by every repository and every machine sharing the home, such an owner from another boot is never proved gone there: the folder is kept and named on a `KEPT` line at every push until its own hook removes it, if it is another machine's running push. No command removes one left by an earlier boot of this machine (a power loss between the two removals or the two makes); when its `.beep-lease` does not begin with the first eight characters of `/proc/sys/kernel/random/boot_id` and no machine sharing the home is pushing, remove it by hand. A `KEPT` line can also name another repository's running push, whose owner is in another PID namespace; it goes when that push ends.

`bun run beep ci leftovers` lists what the hook left: the leases with their verdict, entries of the lease folder that are no lease, the `TMPDIR` folders that no lease of this repository holds (`TEMP`, with the lease their `.beep-lease` names and its owner's state, so a running push of another repository shows there as `LIVE`; one with no readable `.beep-lease`, or naming no lease of its own name, is listed and never removed), the folders the hook made before leases (`beep-pre-push-*`, `beep-base-*` and `beep-baseline-*` in `$TMPDIR`, `/tmp` and each `--legacy-in <dir>`) with their age, size, whether they are this repository's and whether a process works inside them, the old `refs/beep/pre-push/beep-base-*` refs, and the pre-push hooks running. It deletes nothing, and it lists a lease folder on a tmpfs too. With `--remove` it sweeps the dead leases and deletes only the old folders and refs of this repository's hook that no process has open and in which nothing, walked whole, was touched for two hours. Nothing old is removed while any other pre-push hook (`pr ready` included) is running, since an old base folder stays empty all its hook's life and an old checkout is idle while its draft's baseline runs, and nothing at all where the processes in `/proc` cannot be read or the command runs in a PID namespace of its own (`NOTHING SWEPT`).

When a check is interrupted, turbo receives `SIGINT` and, if its process group is still there after 20 seconds, `SIGKILL`; a step of the hook receives `SIGTERM`, then `SIGKILL` after 40 seconds.

A check or a step has a guard, a small process of the same CLI started beside each guarded child. When the CLI is killed outright (`kill -9`), a working guard with readable `/proc` normally sends the child's stop signal within about 2 seconds. It gives the child its usual grace (20 seconds for turbo, 40 for a step), then uses up to three rounds of `SIGKILL` on the group and recorded processes, including recorded processes in other groups. This normally finishes within about 45 seconds. A guard can spend its kill rounds without confirming the run ended. Verify that the processes have exited before cleanup. If all recorded processes disappear but the table still shows members of the child's group, the guard cannot tell whether they belong to the run or the number was reused. It leaves those processes alone and reports uncertain ownership if the monitoring CLI still runs. If the CLI has been killed, it cannot relay the guard's result. The hook's `bun install` and its other short calls have no guard.

The guard also watches the `bun run` that started the CLI, the command a person types and usually kills (`bun run check`, `bun run beep ci preflight HEAD`, and a hook step's own `bun run --silent beep check …`). Killed with `kill -9`, it leaves the CLI running, so the guard normally sends the CLI `SIGTERM` within about 2 seconds. The CLI then stops its child with that child's own signal and grace, removes its clone, base folder and ref, ends the guard, and starts no further step. The guard sends its `SIGKILL` rounds only if the run outlives the grace and 5 seconds more. The CLI itself is never sent `SIGKILL`, and the `bun run` is never signalled. The hook's CLI is started by lefthook, so killing lefthook or `git push` leaves the hook to run to its end.

When a workflow changes, review its conditions, steps and matrix alongside the plan in [PrePushPlan.task.ts](../packages/tooling/tool/cli/src/commands/Ci/PrePushPlan.task.ts) before refreshing the workflow fingerprint. The fingerprints are held in [PrePushWorkflows.data.ts](../packages/tooling/tool/cli/src/commands/Ci/PrePushWorkflows.data.ts), and `bun run beep laws workflow-fingerprints`, part of `bun run check`, refuses the pull request that changes a workflow without writing its new one, so the hook never meets the difference after the merge. The fingerprint also protects the classification of hosted-only steps. An Alchemy plan against provider state, the Cloudflare database safety guard that reads it, deployment, preview access, and the live password-breach test get their proof in Actions. The selected preview checks build the app and run Wrangler in dry-run mode against its generated configuration. The selected browser journeys also run locally. Check processes use a temporary home so Alchemy's local Worker registry is isolated from other checkouts. The push counts as one check run in `~/.cache/beep/host-runs` and its steps read the host's budget, both named to them by path (`BEEP_HOST_BUDGET`, `BEEP_HOST_RUN`), so the temporary home stays isolated; each step's width is a ceiling that the host's part may lower. Read [operations](operations.md) for provider plan and deployment triage.

## Holding a pull request

Add the `hold` label to block a pull request from merging into `main`. The required **Not held** check reads
the current labels on every label change and again when GitHub checks the PR in the merge queue. GitHub removes
a queued pull request if its queue check fails. If the check cannot identify the queued pull request or read its
labels, it fails. Remove `hold` to release the pull request, wait for **Not held** to pass, then queue it again if needed.

## A draft with no checks

Use `gh pr view <number> --json mergeable,mergeStateStatus` to see whether GitHub can build the merge tree. If it
reports `CONFLICTING`, fetch `main`, merge it into the feature branch, and resolve the conflicting files. When
two new packages conflict in the root `tsconfig.json`, retain both project references and run
`bun run config-sync --check` after resolving the file. Stage the resolutions and finish the merge with
`git merge --continue`. If `docs:check` compares the staged upstream changes with the old merge base during
resolution, repeat `bun run check:changed` after the merge commit records both parents and before pushing.

If a partial clone fails to load objects during the merge (`not our ref` or `could not fetch … from promisor remote`),
inspect `git status` and preserve that checkout's work. For a branch already pushed to GitHub, make an ordinary
clone in a separate folder, check out the published feature branch, and retry the merge there.

## A shared failure on main

Use `bun run beep pr publish-draft --title "<title>" --body-file <body.md> --repair <GitHub issue or PR URL>` to request the exception. The hook compares failed task IDs, exits and diagnostics against the same command on untouched, freshly fetched main. A mismatch, unavailable task diagnostic or infrastructure failure blocks the push. The command attaches the repair and both check results to the draft's body. It refuses to update an open PR that is ready. Use `bun run beep pr ready <number>` after the shared repair lands. It requires a green prospective merge of the draft's current head before marking it ready.

## A red check after publication

Read the failed job's exact command, diagnostic and tested main. Reproduce the selected check on the head merged with that base. A green branch-only run proves a different tree. A cached pass names the task and its cache, and a provider result names the hosted job and run that observed it. When those receipts are missing, say what remains unverified.

For a documentation failure, run the documentation shard on the combined tree. Inspect package doc-task registration and every ledger that the job compares, including shared changes from main. #988, #989, #994 and #995 passed worktree checks while integration exposed documentation regressions addressed by #996. Repair the shared defect in its own PR when it reproduces on main. Keep each feature PR scoped to the work it owns.

When your pull request is green, merge it with `bun run beep pr merge <n> --wait --head <sha>` and tell Benjamin
after it lands. Remove your own clean, merged worktree and local branch. List worktrees with changes or unmerged
branches for Benjamin. See [releasing](releasing.md) for the rest of the path.
