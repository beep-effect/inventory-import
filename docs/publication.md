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

Run `bun run beep ci preflight HEAD` to diagnose a failed push, or supply the ref that failed. The command builds the prospective merge in a temporary clone with its own index, configuration and frozen install. A conflict, tool or install failure, unknown workflow revision, or failed check stops publication. The receipt names the head, base and tree. CI selection comes from `beep check profile` on that tree. Local Turbo replays appear in the task output and are scoped to that run. A later invocation builds a fresh receipt. The hook and preflight remove their temporary clones on exit.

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
