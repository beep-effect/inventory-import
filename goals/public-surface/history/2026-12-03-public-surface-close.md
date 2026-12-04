---
type: History
title: "Public surface, the closing note"
description: "Steps 12 to 14 in one pull request: the UI packages after UI Grammar closed, the law refusing with no ledger, its re-run by readers who did not write it, and the messy sample through Confirm on the final tree."
---

# Public surface, the closing note

The goal closes in one pull request, built on UI Grammar's close (`8fb558dea`, #1022) and merged with `main` at
`094e3d52c`. The portfolio delegate wrote steps 12 and 13 in `.claude/worktrees/post-ui-public-surface`; the
public-surface session took the working tree over when the delegate finished, committed it as it stood, merged `main`,
and wrote this close.

## Step 12, the UI packages

`@beep/browser` opens its six modules (Dom, Focus, PageRuntime, PerKey, Storage, Window) by exact keys, and every
reader, test double and law that recognised the old paths uses them. The UI packages' `internal/` folders hold
`identity.ts` and nothing else: `packages/access/web`, `packages/review` and `packages/foundation/ui-system/form`.
`packages/catalog/web`, the app's web folder and the kit have none. `packages/infra`'s auth integration helper, read
by `Inventory.stack.ts` alone, moved into its `internal/`.

## Step 13, the law refuses

`internals:check` is a task of the tooling package, so the root check runs it, and it has no ledger. Each of the 15
rules fails the check on its own fixture when selected alone (`packages/tooling/tool/cli/test/Internals.test.ts`); a
fixture of vendored findings is reported and passes.

## Step 14, re-run and seen

**The law, re-run.** Two readers who did not write the law ran `bun run beep laws internals --workspaces --files`:
the orchestrator on the delegate's working tree (43 workspaces, 3,081 files, 292 findings, all vendored:
[verification](2026-12-03-public-surface-verification.md)), and the public-surface session on the merged trees.
At `6f5d951f2` (`main` at `094e3d52c`) it exited 0: 43 workspaces, 3,087 files, 292 findings, all vendored.
`main` then took identity's close (#1018, `af435945a`), which gave every package an `internal/identity.ts`. On that
merge the law refused four packages whose pattern keys could reach the new folder (`packages/catalog/web`,
`packages/client`, `packages/foundation/ui-system/ui`, `packages/usage/domain`: rule `undenied-internal`), so each
gained the `"./internal/*": null` key the others have. The final reading exited 0: 42 workspaces and 3,138 files
(1,719 public, 175 internal, 1,081 test, 163 vendored), and 290 findings, all vendored, the upstream note's subject:
258 self-imports, 17 barrels, 8 index keys, 4 unexported public files, 1 internal name, 1 internal signature and 1
re-export from `internal/`.

**The rest of the acceptance, checked on the same tree.** Every workspace's `package.json` has an `exports` field.
`apps/inventory`'s is `{}`, so `@inventory/app/src/server/App.layer.ts` does not resolve. No ledger file names the
internals law. `bun run check:changed` found two failures on the merged tree, both fixed in `6f5d951f2`: the
internals test's `Effect.forEach` without a `concurrency`, and `internals:check` out of name order in the tooling
package's `turbo.json`.

**The messy sample, seen on screen.** On the merged tree, after `bun run db:reset`, a plain Vite server on port 5178,
headless Chromium, signed in as Dana Whitfield in Example Works (test):

| Step | What the screen read |
| --- | --- |
| Upload | Pressed "Use items_messy.csv" |
| Review | "200 rows read · 20 values fixed automatically"; Needs a decision 24, Cannot import 21, Ready 155, All 200; the confirm button read "Import 155, skip 45" |
| Confirm dialog | "Import 155 items?"; 45 not imported (Needs a decision 24, Cannot import 21); Fixed by a rule 17, Unchanged from the file 138 |
| Result | "Imported items_messy.csv"; Not imported 45, Imported 155; Take back this import offered |
| Items | "155 items" |

That walk ran at `6f5d951f2`. It was run again, after a fresh `bun run db:reset`, on the final tree at `c5332a778`
(identity's close merged, the four null keys added) and read the same at every step, with "Already there 0" and "All
200" beside the Result's counts. Both times the console showed only the live-read WebSocket failures plain Vite always
has (`docs/commands.md`): 18 of 18 errors on the second walk. The earlier walk at `8fb558dea` read the same counts
([row 39](../../quality-shortlist-build/history/2026-12-03-review-reload.md)).

## What was not checked

The full `bun run check` runs as the pre-push hook and in CI on the pull request. Neither the walk nor the counts
were run under `bun run dev` (the Alchemy stack). The note for beep-effect on the vendored packages is Benjamin's to
send.
