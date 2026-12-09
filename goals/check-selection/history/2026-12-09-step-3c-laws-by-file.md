---
type: History
title: "check-selection step 3c: a ledger law that judges one file at a time checks the changed files against main's ledger"
description: The listed ledger laws gain a by-file mode inside ledger-laws:check, a change they cannot hold to one file runs them whole, and the both-ways comparison over 20 merges into main puts comment-paths and unrun-examples on the list; five laws stay whole because main already failed them.
---

# Step 3c: a ledger law that judges one file at a time checks the changed files against main's ledger

The lane built Benjamin's decision of 2026-12-06,
[a file law checks changed files against main's ledger](../../../explorations/check-selection/decisions/2026-12-06-a-file-law-checks-changed-files-against-mains-ledger.md),
with the SPEC's constraint "A law is per file by proof. It is run both ways over history; one whose verdicts differ
runs whole." It stands on step 3b (`check-selection/step-3b-cached-laws`), which left the 25 laws that read a ledger
against main in `LedgerLaw`.

## What was built

- **The by-file mode** (`listedLawByFile`, `packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts`): the
  named-files mode of a listed law, extended. It reads only the files changed since the commit the ledger is compared
  with, holds each as the whole run holds it (a number that fell included, which the edit hook's named mode leaves to
  the whole run), and gives `ledgerAgainst` the ledger's lines for the changed files against every file the law lists,
  so a deleted file's line and a moved file's line are refused as the whole run refuses them. The base is the one the
  ledger already uses (`comparedBase`, now exported from `ledger.ts`: the merge base with main, the first parent on
  main, or `LEDGER_BASE`). The changed paths are `git diff --no-renames` since it with the untracked files
  (`touchedSince`), so a move names both paths.
- **Which laws have the mode** (`FileLaw`, `LawsByFile.schema.ts`): the seven ledger laws in `listedLawOf`'s shape,
  `comment-paths`, `literal-aliases`, `option-identity`, `readonly`, `test-asserts`, `test-bodies` and
  `unrun-examples`. The other eighteen of `LedgerLaw` read across files (`provenance`, `assertions`, `atom-builds`,
  `block-files`, `module-folders`, `pattern-keys`, `unions`, report 03's class c) or have a shape of their own
  (`heldFindings` or their own code: `atom-names`, `component-names`, `event-props`, `props-types`, `or-die`,
  `unchecked`, `waits`, `words`, `diagnostics`, `fast-refresh`, `defaults`), and run whole.
- **The list** (`ByFileLaw`, same file): the laws `ledger-laws:check` runs by file. The CLI's test
  (`test/LawsByFile.test.ts`) refuses a law on it that is not a `FileLaw`, whose recorded comparison is missing, ran
  by file on no merge, or has a differing verdict. Adding `readonly` to the list makes that test fail (tried, undone).
- **When a law runs whole anyway** (`wholeReason`, `LawsByFile.rules.ts`): any changed path that is a part of its
  ledger or its marker, under the CLI's folder or a workspace the CLI imports however far, a `package.json` (it routes
  a file to a part of the ledger), a `.gitignore` (it decides what is listed), a `vendor.json` (the kit's hashed files)
  or `bun.lock`; and when no base can be read (no main, a shallow checkout, an unfit `LEDGER_BASE`).
- **`bun run beep check ledger-laws`** gains `--mode chosen|whole|by-file` (default `chosen`: the list by file, the
  rest whole), `--law` (repeatable) and `--verdicts-to <file>`. Each verdict line says how the law was run and why:
  `comment-paths:check passed in 0.3 s, by file: 4 paths changed since 66bb925a1, against its ledger there`, or
  `..., whole: bun.lock changed: what is installed parses the code`.
- **`bun run beep check by-file --last <n> [--write]`**: the both-ways comparison. For each of the latest `n` merges
  of pull requests into main, oldest first, it checks the merge out in `.scratch/by-file/tree` (taken off at the end)
  and runs today's CLI there: `check ledger-laws --mode whole` and `--mode by-file` over the seven, with the merge's
  first parent as `LEDGER_BASE`; and whole at that first parent (the previous merge's run when it is that commit), so
  a differing verdict is told apart by whether main already failed the law. `--write` keeps the counts in
  `packages/tooling/tool/cli/by-file-comparisons.json`.

## The comparison

Run on tbk-worker, 2026-12-09, `bun run beep check by-file --last 20 --write`, alone on the machine: 20 merges from
#1401 (`37d0671f1`) to #1406 (`889fb8b31`), about 90 minutes.

| Law | Merges | Run by file | Main failed it before | Differing, main green before | Differing, main red before | On the list |
| --- | --- | --- | --- | --- | --- | --- |
| `comment-paths` | 20 | 9 | 0 | 0 | 0 | yes |
| `unrun-examples` | 20 | 9 | 0 | 0 | 0 | yes |
| `literal-aliases` | 20 | 9 | 13 | 0 | 7 | no |
| `option-identity` | 20 | 9 | 4 | 0 | 2 | no |
| `readonly` | 20 | 9 | 13 | 0 | 7 | no |
| `test-asserts` | 20 | 9 | 14 | 0 | 7 | no |
| `test-bodies` | 20 | 9 | 5 | 0 | 2 | no |

- **11 of the 20 merges ran every law whole** in the by-file mode, by the rules above: 8 changed the CLI's folder
  (#1401, #1376, #1385, #1391, #1410, #1387, #1389, #1406; #1387 by its `ledgers/provenance.json` alone), one a
  `package.json` (#1396), two `bun.lock` (#1392, #1411). Their verdicts are the whole run's twice
  and agree by construction.
- **9 ran by file**: #1394, #1395, #1397, #1404, #1407, #1408, #1409, #1398, #1399. The seven laws took 1.5 to 2.6 s
  between them by file, against 93 to 99 s whole.
- **Every differing verdict is whole Failed, by file Passed, on a merge whose first parent failed the law whole
  already.** Main is red for these laws since the admin drain: for example `readonly` and `test-bodies` refuse
  `packages/access/host/test/OrganizationKeys.slow.test.ts`, which #1399 did not touch. The whole run judges the tree;
  the by-file run judges what the merge changed. On no merge whose main passed a law did the two differ.
- **The list holds the strict count**: a law with any differing verdict, on a green main or a red one, stays whole
  until a recorded comparison has none. Whether a difference on a red main should count is Benjamin's (below); the
  record keeps both counts, so answering changes one line of the test and the list, not the comparison.

## Not checked

- The by-file mode in CI: nothing was pushed. On a pull request's run the base is the merge base with `origin/main`;
  a shallow checkout reads no base and runs every law whole.
- A whole run on a schedule (the nightly run of step 1, not built) is what finds a red main once laws run by file;
  until it exists, `--mode whole` must be asked for.
- `check:changed` and the pre-push hook still run `ledger-laws:check` as turbo does, now in `chosen` mode; their
  time was not measured (step 5).
- 20 merges is the span this lane chose to run; whether it is enough proof is asked below.
