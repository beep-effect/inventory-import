---
type: Reference
title: Publishing and diagnosing CI
description: How to check the proposed merge before publishing, read the result, and publish an explicit draft against a failing main.
---

# Publishing and diagnosing CI

Run `bun install --frozen-lockfile` in each checkout. Bun's prepare step applies the compiler patches, registers the documentation hooks and the two that remove [orphaned package folders](commands.md#bun-run-beep-leftovers) after a checkout or a merge, and installs the pinned Lefthook pre-push, pre-commit and prepare-commit-msg adapters. Local installs also [share merged hooks across worktrees](agents.md#share-hook-programs-across-worktrees). Use the Bun and Node versions in `.bun-version` and `.tool-versions`. Install ripgrep, Chromium or Chrome, and the Java version in the ontology's ROBOT lock for the checks that need them.

Run `bun run check:changed` before a commit. It runs the first stage of CI's plan for the change since `origin/main`: the law partitions the plan allocates (`bun run beep ci plan`), each law replayed by turbo while the files it reads are unchanged. The type-check, lint, tests, proofs and builds the change reaches are CI's; `bun run beep check changed --stage reached` runs the type-check and lint of the changed packages and their dependents and the changed packages' own tests and proofs here too. A check or a push that starts Turbo waits for a [host slot](standards/engineering.md) when the host already runs as many as it has CPUs for, says so, and starts by itself.

The pre-commit hook runs `bun run beep lint fix --staged`: the imports law's repair, oxlint's fixes and oxfmt over the
staged files whose working copy is the staged one, and the fixes join the commit. A partially staged file is named and
left as it is, and a merge being committed is left alone. It never refuses a commit; what it cannot fix is printed, and
hosted CI stays the check ([decision](../explorations/ideal-architecture/decisions/2026-12-05-pre-commit-runs-lint-fix.md)).
When a package.json, `bun.lock` or `bunfig.toml` is staged, it then runs `bun run beep deps lockfile --staged`:
`bun install --lockfile-only` rewrites `bun.lock` and a changed one joins the commit, so a `bun install` after pulling
it changes nothing. A `bun.lock` with unstaged changes of its own is left alone, and CI's `lockfile:check` stays the
check ([decision](../explorations/ideal-architecture/decisions/2026-12-05-pre-commit-brings-bun-lock-along.md)).
A checkout installed before it registers the hook with `bun install`.

### Push a feature branch

Do not stack pull requests. Fold dependent work into the open parent pull request or wait for it to land
and open the next one against `main`.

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

The hook runs the first stage of CI's plan for the prospective merge, the laws the change touches, and nothing heavier: one step for each half of the laws, each given the law partitions the plan allocates. It prints `CI ONLY: <step>` for every step CI's heavy jobs run for that change (type-check, lint, tests, proofs, builds, journeys, Fallow, the preview) and leaves them to CI, where `ci.yml`'s `plan` job runs the first-stage laws inline on scoped non-CLI pull requests (mirroring computed `lane:*` and `skipped:*` marks to the step summary and PR labels) before any heavy job starts, a merge group runs what its change reaches forced, and a nightly forced run of everything on `main` at 03:17 UTC backs every pull-request skip (a red night blocks `bun run beep pr merge` until a green night clears it). It uses the commits and destination refs Git sends, including raw commit IDs, branches other than the one checked out, and pushes with several feature branches. It fetches `main` from the actual push destination. The pinned base applies to that push even if main advances during the run. The current-main check at merge still applies: `main`'s merge queue runs CI on the head merged with the `main` there is then, before it lands.

A push over SSH opens its connection before the hook runs and holds it open and silent until the hook ends, so the connection needs a keepalive or it can be dropped after a passing hook. `bun install` sets one: `bun run beep conflicts install` writes `core.sshCommand` as `ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=6` in the clone's configuration, which its worktrees share. A `core.sshCommand` already set, in the clone or in the person's or the system's git configuration, is left as it is, and the install says what to add to it. `GIT_SSH_COMMAND` in the environment still wins over both; a `GIT_SSH` in the environment no longer applies once the install has written the value, since `core.sshCommand` outranks it.

Run `bun run beep ci preflight HEAD` to diagnose a failed push, or supply the ref that failed. It runs every step CI selects for the change, the heavy ones the hook leaves to CI included; `--stage first` runs only what the hook runs. `bun run beep pr ready` runs every step too. The command builds the prospective merge in a temporary clone with its own index, configuration and frozen install. A conflict, tool or install failure, unknown workflow revision, or failed check stops publication. The receipt names the head, base and tree. CI selection comes from `beep check profile` on that tree. Its Turbo steps read the workstation's shared cache, the folder `TURBO_CACHE_DIR` names for `bun run check`, through links to its archives and duration metadata. Turbo writes its restore manifests in the lease. Each step's REPLAYED line and the receipt's, before the PASS line, say how many tasks were replayed from it. Without a `TURBO_CACHE_DIR`, the steps use the clone's own cache, removed with the clone. The laws that are never cached run every time. A later invocation builds a fresh receipt. A passing push ends on its PASS line with the minutes it took; when the check took over ten minutes, the line also says to run `git ls-remote <remote> <ref>` before pushing again if `git push` then exits 141 or prints no ref update, since the push may have been lost on its way to the remote.

### Where the hook works, and what it leaves

The hook and preflight work in a lease folder, `~/.cache/beep/pre-push/<repository>/<lease>/` (`$XDG_CACHE_HOME` replaces `~/.cache`), named on their `LEASE` line. It holds the clones and the baseline of a draft, and its base ref is `refs/beep/pre-push/<lease>`. The `TMPDIR` of the install and of every step is a folder of the lease's own outside it, `~/.cache/beep/t/<nonce>`, named by the nonce of at most six characters the lease's name ends with, and named on the `TOOLS` line. It is short because a step may bind a Unix socket in a folder it makes under `TMPDIR`, and a socket's path is at most 107 bytes: a slow test's PostgreSQL socket under the lease folder was about 138 bytes and failed, and is about 70 here for a home of ordinary length. The hook makes it where no folder of that name is, and stops, naming it, if one is there; it holds one file, `.beep-lease`, with the lease's name. The lease's name spells its owner: the boot, the PID namespace, the pid and the time the process started. The folder, the ref and the `TMPDIR` are removed when the hook ends, passing, failing, interrupted (Ctrl-C, `SIGTERM`) or hung up (`SIGHUP`, a closed terminal). Under `nohup bun run beep …` the hangup is not ignored, since `bun run` clears it before the CLI starts, so the run ends cleanly as for Ctrl-C (status 130). To let a preflight outlive its terminal, start it in a session of its own with its output in a file, `setsid bun run beep ci preflight HEAD > preflight.log 2>&1 < /dev/null &` (a process with no controlling terminal is sent no hangup when a terminal closes). The hook refuses a lease folder or a `TMPDIR` on a tmpfs or ramfs, where every clone and temporary file would be held in memory: set `XDG_CACHE_HOME` to a folder on disk.

A hook killed with `SIGKILL`, or a host that lost power, leaves its lease. The next hook or preflight sweeps such leases at its start and says so (`CLEANED <n> leftovers of pushes whose process is gone: <f> folders, <r> refs`). A lease is removed only when its owner is proved gone: its pid is not in `/proc` (never proved where `/proc` is mounted with `hidepid`), the pid now belongs to a process that started at another time, or the lease was made in an earlier boot of this machine. The `<repository>` folder's name holds this machine's `/etc/machine-id`, so machines sharing a home keep their leases apart, and a lease of another boot with no folder in this machine's lease folder may be another machine's and is kept. A lease of another PID namespace, or any lease when `/proc` cannot be read or is another namespace's, is kept; each lease kept or not removed is named on its own `KEPT` line. A dead lease's `TMPDIR` goes with it only when it and `~/.cache/beep/t` are folders, not links, and its `.beep-lease` holds exactly that lease's name; anything else there is kept and named on a `KEPT` line. A `TMPDIR` whose lease is already gone (a hook killed between the two removals, or between making the two) is removed only when its `.beep-lease` names a lease whose nonce is the folder's name and whose owner is proved gone. Since `~/.cache/beep/t` is shared by every repository and every machine sharing the home, such an owner from another boot is never proved gone there: the folder is kept and named on a `KEPT` line at every push until its own hook removes it, if it is another machine's running push. No command removes one left by an earlier boot of this machine (a power loss between the two removals or the two makes); when its `.beep-lease` does not begin with the first eight characters of `/proc/sys/kernel/random/boot_id` and no machine sharing the home is pushing, remove it by hand. A `KEPT` line can also name another repository's running push, whose owner is in another PID namespace; it goes when that push ends.

`bun run beep ci leftovers` lists what the hook left: the leases with their verdict, entries of the lease folder that are no lease, the `TMPDIR` folders that no lease of this repository holds (`TEMP`, with the lease their `.beep-lease` names and its owner's state, so a running push of another repository shows there as `LIVE`; one with no readable `.beep-lease`, or naming no lease of its own name, is listed and never removed), the folders the hook made before leases (`beep-pre-push-*`, `beep-base-*` and `beep-baseline-*` in `$TMPDIR`, `/tmp` and each `--legacy-in <dir>`) with their age, size, whether they are this repository's and whether a process works inside them, the old `refs/beep/pre-push/beep-base-*` refs, and the pre-push hooks running. It deletes nothing, and it lists a lease folder on a tmpfs too. With `--remove` it sweeps the dead leases and deletes only the old folders and refs of this repository's hook that no process has open and in which nothing, walked whole, was touched for two hours. A process whose open paths refuse to be read (another user's, or one of yours that is not dumpable, such as `op`, `ssh-agent` or the session's `systemd`) is passed over: none of them works in a clone the hook made, and the running-hook and two-hour rules still hold. Nothing old is removed while any other pre-push hook (`pr ready` included) is running, since an old base folder stays empty all its hook's life and an old checkout is idle while its draft's baseline runs, and nothing at all where the processes in `/proc` cannot be read or the command runs in a PID namespace of its own (`NOTHING SWEPT`).

When a check is interrupted, turbo receives `SIGINT` and, if its process group is still there after 20 seconds, `SIGKILL`; a step of the hook receives `SIGTERM`, then `SIGKILL` after 40 seconds.

On Linux, the CLI starts guarded work through a supervisor that leads its own process group. The supervisor installs its signal handlers before starting the command in that same group. If a tool forks and exits between process-table reads, its child still belongs to the group. The supervisor can signal its own group until it exits. A process that moves into another group can be targeted individually only if the supervisor recorded its identity and can still verify it.

If the CLI dies, the supervisor can detect the closed control pipe. If the outer `bun run` dies first, the supervisor checks the CLI's identity before asking it to stop with `SIGTERM`. The command's normal stop signal and grace period apply. A process-table read can fail, and elapsed time alone gives no proof that every process stopped. Check the remaining processes before removing files. Short helper calls such as `git` and the hook's install run directly. The launcher monitored by a check is its `bun run` parent when one was identified during startup.

When a workflow changes, review its conditions, steps and matrix alongside the plan in [PrePushPlan.task.ts](../packages/tooling/tool/cli/src/commands/Ci/PrePushPlan.task.ts) before refreshing the workflow fingerprint. The fingerprints are held in [PrePushWorkflows.data.ts](../packages/tooling/tool/cli/src/commands/Ci/PrePushWorkflows.data.ts), and `bun run beep laws workflow-fingerprints`, part of `bun run check`, refuses the pull request that changes a workflow without writing its new one, so the hook never meets the difference after the merge. The fingerprint also protects the classification of hosted-only steps. An Alchemy plan against provider state, the Cloudflare database safety guard that reads it, deployment, preview access, and the live password-breach test get their proof in Actions. In `ci preflight`, the selected preview checks build the app and run Wrangler in dry-run mode against its generated configuration, and the selected browser journeys also run locally. Check processes use a temporary home so Alchemy's local Worker registry is isolated from other checkouts. The push counts as one check run in `~/.cache/beep/host-runs` and its steps read the host's budget, both named to them by path (`BEEP_HOST_BUDGET`, `BEEP_HOST_RUN`), so the temporary home stays isolated; each step's width is a ceiling that the host's part may lower. Read [operations](operations.md) for provider plan and deployment triage.

## Holding a pull request

Add the `hold` label to block a pull request from merging into `main`. The required **Not held** check reads
the current labels on every label change and again when GitHub checks the PR in the merge queue. GitHub removes
a queued pull request if its queue check fails. If the check cannot identify the queued pull request or read its
labels, it fails. Remove `hold` to release the pull request, wait for **Not held** to pass, then queue it again if needed.

The orchestrator merges every ready pull request without being asked
([decision](../goals/orchestrate/decisions/2026-12-25-the-holder-keeps-merging-ready-pull-requests.md)).
If yours must wait, keep it a draft, or add `hold` with a comment that says why and what ends the wait.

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

Use `bun run beep pr publish-draft --title "<title>" --body-file <body.md> --repair <GitHub issue or PR URL>` to request the exception. The hook compares failed task IDs, exits and diagnostics against the same command on untouched, freshly fetched main. A mismatch, unavailable task diagnostic or infrastructure failure blocks the push. The command attaches the repair and both check results to the draft's body. It refuses to update an open PR that is ready. Use `bun run beep pr ready <number>` after the shared repair lands. It requires a green prospective merge of the draft's current head before marking it ready. The orchestrator may mark a draft of this repository ready directly once every GitHub check on its latest version is green ([decision](../explorations/agent-autonomy/decisions/2026-12-26-a-draft-of-ours-is-ready-on-green-github-checks.md)).

## A red check after publication

Read the failed job's exact command, diagnostic and tested main. Reproduce the selected check on the head merged with that base. A green branch-only run proves a different tree. A cached pass names the task and its cache, and a provider result names the hosted job and run that observed it. When those receipts are missing, say what remains unverified.

For a documentation failure, run the documentation shard on the combined tree. Inspect package doc-task registration and every ledger that the job compares, including shared changes from main. #988, #989, #994 and #995 passed worktree checks while integration exposed documentation regressions addressed by #996. Repair the shared defect in its own PR when it reproduces on main. Keep each feature PR scoped to the work it owns.

The orchestrator merges every ready pull request without being asked, unless it is a draft or
[on hold](#holding-a-pull-request). You may still merge your own green one first, only through
`bun run beep pr merge <n> --wait --head <sha>`.
Never use a systemd timer or a direct `gh pr merge`. Tell Benjamin after it lands. Remove your own clean,
merged worktree and local branch. List worktrees with changes or unmerged branches for Benjamin. See [releasing](releasing.md) for the rest of the path.
