---
name: deps-update
description: Updates Inventory Import dependencies, synchronizes versions, repins Alchemy to upstream main, and owns the dated pull request through merge. Invoke with /deps-update.
disable-model-invocation: true
---

# Update dependencies

Invocation authorizes the dated branch, update, verification, push, and merge through the repository's gate. Start in a fresh worktree immediately. Use the workstation's local date. From any checkout of this repository, resolve the dated names and fetch main. Inspect an existing local or remote branch or PR for that name before creating it, including merged PRs whose branch was deleted.

```sh
root=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
day=$(date +%m-%d-%y)
branch="@chore/deps-update-$day"
tree="$root/.claude/worktrees/deps-update-$day"
git -C "$root" fetch origin refs/heads/main:refs/remotes/origin/main
git -C "$root" worktree list --porcelain
```

If the dated name already exists, inspect its worktree, local and remote tips, dirty files and PR. Resume the same update where it stopped. Preserve other work. If today's run already merged, report its PR. For a new run, create the worktree and branch together:

```sh
git -C "$root" worktree add --no-track -b "$branch" "$tree" origin/main && cd "$tree"
```

Run subsequent commands from the update worktree. Keep short notes in its ignored `.scratch/` directory with version moves, failing commands, fixes and CI links.

## Move the registry dependencies

Use the Bun version in `.bun-version` and Node in `.tool-versions`. Bootstrap this checkout and run the updater in sequence:

```sh
bun install --frozen-lockfile &&
  bun run beep deps update &&
  bun version-sync --write
```

The middle line is Inventory Import's command for `bun deps:update`. It consults the repository's held list, synchronizes versions, and installs the new lockfile. Run the explicit sync even when the updater found no moves. If the install fails, inspect the reported rollback, restore the install with `bun install`, fix the cause and retry. [Dependency groups and holds](../../../docs/sync-commands.md)

Inspect the manifest and lockfile diff and exercise the consumers of changed packages. For example, the embedded PostgreSQL upgrade changed the real server's `SHOW server_version_num`. The SCIM test checks that exact value and then exercises provisioning and rollback. Keep those behavioral assertions when updating the expected version.

Commit the reviewed updater changes as a checkpoint before repinning. The repin refuses dirty manifests, lockfile, patches and vendor inputs because it can restore them from HEAD. Skip the checkpoint commit if there are no changes.

## Repin Alchemy and verify the result

Compare the `commit` prefix in `vendor/alchemy/sources.json` with the SHA from `git ls-remote https://github.com/alchemy-run/alchemy refs/heads/main`. If they differ, run:

```sh
bun run beep vendor alchemy repin main
```

Record the exact resolved commit. The command fetches the upstream builds, carries patches, rewrites workspace versions and lockfile hashes, and proves an install without the preview registry. If a new head has no build for a package, check upstream's **Package Preview** run and retry once the missing package's registry URL redirects to its tarball. A patch failure names the patch and its proof. After any failure, inspect the actual pin and diff first: an early failure rolls back, while a final full-check failure leaves the candidate in place. Verify the npm-only `@alchemy.run/test` release matches the vendored Alchemy release. [Repin and recovery](../../../vendor/alchemy/README.md)

Run all three commands on the resulting tree, including when the pin was already current:

```sh
bun run build
bun run lint
bun run check
```

Run these as separate steps so each has its own exit result. Diagnose failures from the failing task, fix compatibility issues, and repeat verification on the revised head. If an expensive test times out under load, rerun it unchanged in isolation before changing the test.

**When Benjamin directs checks to CI**, run the repin itself on the hosted runner. Even `--no-full-check` runs patch proofs and Vitest. Use a fresh temporary ref and your actual checkpoint SHA. Check out that SHA, run the repin, commit the generated files and upload the commit as a Git bundle. Install ripgrep on the hosted runner before running the three verification commands. The CLI's packet-search test spawns `rg` and fails with `spawn rg ENOENT` if it is missing. If a runner prerequisite fails after the bundle is available, correct the setup and rerun against the same generated commit. [Repin job](https://github.com/beep-effect/inventory-import/blob/b1f52e1811397f126def2b656329511691afd453/.github/workflows/deps-repin-rehearsal.yml) · [Passing verification job with ripgrep](https://github.com/beep-effect/inventory-import/actions/runs/47434196581)

Download the artifact, use `git bundle verify`, fetch its generated ref, confirm its parent equals the checkpoint, inspect the changed paths and fast-forward the update branch. Keep the temporary workflow outside the PR. A green PR check and a still-running rehearsal are separate results.

## Publish and own the merge

Stage the generated changes and any compatibility fixes. A commit imported from the runner already contains its generated changes. If both updates leave the tree identical to the base, report the versions and verification results and finish without an empty PR.

Follow the [publication procedure](../../../docs/publication.md). When instructed to use hosted checks, push with `git push --no-verify -u origin "$branch"`. Open or update one PR into `main` with the before/after versions, upstream commit, verification links, and session provenance. Watch it through merge. On each failure, review thread or conflict, inspect the evidence, fix what applies, push the same branch and wait for the revised head's results. When main moves, inspect the tested base and GitHub merge queue entry first. A queued PR can show as behind main while the queue tests the combined tree. Leave that entry in place and monitor its result. GitHub rejects pushes to queued branches with GH006. For an unqueued PR with a stale tested base under CI-only instructions, integrate main on the branch and let CI test the combined tree.

After the three commands pass, verify the current head, required checks, review threads and tested main. Merge through `bun run beep pr merge <number> --head <sha>` or the harness merge tool after enforcing the same current-main and exact-head checks, confirm GitHub reports **merged**, and record the PR and merge commit. Remove the run's own clean worktree and temporary refs after preserving any requested notes.
