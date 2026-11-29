---
type: Research
title: "Merge conflicts: a census of main, and what beep-effect does about the same files"
description: "Every merge commit reachable from main replayed with git merge-tree: which files conflicted, how often and why, beside beep-effect's treatment of decision logs, generated files and root scripts."
from: explorations/merge-conflicts
---

# Conflict census

## Method

Every merge commit reachable from `origin/main` on 2026-11-29 (461) was replayed with
`git merge-tree --write-tree --name-only <parent 1> <parent 2>`; exit status 1 means the merge conflicted, and the
names printed are the conflicted files. A branch that was rebased leaves no merge commit, so every count is a lower
bound. Not measured: beep-effect's own conflicts, because it squash-merges and the branch history is gone.

## Counts

- 161 of 461 merges conflicted; 88 of the 161 on 2026-11-29.
- Of the last 80 merged pull requests, 41 had at least one conflicted merge (#139 had 7; #144 and #142 had 6 each).
- 99 of the 161 conflicted in logs, plans, generated files and root registries only: no source file.
- 92 of the 161 conflicted in exactly one file; in 32 of those the file was
  `explorations/ideal-architecture/DECISIONS.md`.

| Kind | Conflicts (merge and file) | Worst files (merges) | Why |
| --- | --- | --- | --- |
| Append-only logs | 68 | `explorations/ideal-architecture/DECISIONS.md` (49), `goals/defaults-at-boundaries/VERDICTS.md` (16) | every session appends at the same last line |
| Status and standing documents | 59 | `CLAUDE.md` (17, none after 2026-11-26, when it was split into `docs/`), `goals/quality/PLAN.md` (9), `goals/module-kinds-everywhere/PLAN.md` (8) | several lanes rewrite one status cell with counts and pull request numbers |
| Generated files | 43 | `ledgers/module-headers.json` (7), `ledgers/empty-checks.json` (7), `Encoded.types.test.ts` (6 across two packages) | one ledger per law for the whole repository; the type test numbers its imports `M0..Mn`, so one new module renumbers every line |
| Root registries | 23 | `package.json` (15), `turbo.json` (4) | `check`, `check:full` and `check:ci` are lines of about 850 characters, each naming every law; new scripts and tasks are appended at the end |
| Source and tests | 253 | `packages/catalog/web/test/ReviewModelFold.fold.test.ts` (5) | 140 of the 253 are in the 8 largest merges: repository-wide sweeps (#126, #130, #118, #95, #139) crossing feature branches |

## beep-effect, read at `bee3e205`

- One file per decision: 120 goals keep `decisions/<date>-<slug>.md` with frontmatter (`title`, `date`, `lane`,
  `reversal`) and `history/<date>-<slug>.md` for evidence; one goal still has a single `DECISIONS.md`.
- Generated catalogs are one shard per owning package (`standards/generated-artifacts.policy.md`, "Per-package
  shards", 2026-10-15): a shared generated file made each merge turn the other open pull requests dirty.
- Two generated inventories are no longer committed ("Uncommitted scans" in the same policy).
- `"check": "beep-cli check"`: the list of checks is in the CLI, not in a script line.
- `.gitattributes`: `merge=regenerate`, a driver that always leaves the path conflicted, for projections, and
  `merge=union` for one append-only ledger. Its policy records that GitHub computes mergeability on its servers and
  ignores a local driver.
- Left as it is there: `PLAN.md` status cells hold pull request numbers and progress, and the root `package.json`
  has 601 lines.
