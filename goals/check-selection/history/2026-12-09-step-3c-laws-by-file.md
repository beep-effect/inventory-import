---
type: History
title: "check-selection step 3c: a ledger law that judges one file at a time checks the changed files against main's ledger"
description: The listed ledger laws gain a by-file mode inside ledger-laws:check, a change they cannot hold to one file runs them whole, and the both-ways comparison over the latest 50 merges into main puts all seven on the list; their only differing verdicts came where main already failed the law, which Benjamin decided do not count.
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
- **The list** (`ByFileLaw`, same file): the laws `ledger-laws:check` runs by file. By Benjamin's two answers of
  2026-12-09, [a difference counts only where main passed the law](../../../explorations/check-selection/decisions/2026-12-09-a-by-file-difference-counts-only-where-main-passed-the-law.md)
  and [the comparison covers the latest fifty merges](../../../explorations/check-selection/decisions/2026-12-09-the-both-ways-comparison-covers-the-latest-fifty-merges.md),
  the CLI's test (`test/LawsByFile.test.ts`) holds the list to exactly the `FileLaw`s whose recorded comparison
  covers at least 50 merges, ran them by file at least once where main passed them before the merge, and found no
  differing verdict there. A difference where main already failed the law is kept in the record and printed, and does
  not count. Adding a law the record does not earn makes the test fail (tried with the 20-merge record, undone).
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

Run on tbk-worker, 2026-12-09 and 10, `bun run beep check by-file --last 50 --write`, on the final code of this
commit, alone but for one other session's law run in its last hour: 50 merges from #1352 (`3b0f939b8`) to #1406
(`889fb8b31`), about four and a half hours. An earlier 20-merge run (#1401 to #1406) found the same pattern and is
superseded by this one.

| Law | Merges | Run by file | Of those, main passing before | Main failed it before | Differing, main passing | Differing, main failing already | On the list |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `comment-paths` | 50 | 24 | 24 | 2 | 0 | 0 | yes |
| `literal-aliases` | 50 | 24 | 15 | 22 | 0 | 9 | yes |
| `option-identity` | 50 | 24 | 22 | 4 | 0 | 2 | yes |
| `readonly` | 50 | 24 | 15 | 22 | 0 | 9 | yes |
| `test-asserts` | 50 | 24 | 15 | 23 | 0 | 9 | yes |
| `test-bodies` | 50 | 24 | 20 | 14 | 0 | 4 | yes |
| `unrun-examples` | 50 | 24 | 24 | 0 | 0 | 0 | yes |

- **26 of the 50 merges ran every law whole** in the by-file mode, by the rules above: each touched the CLI's folder or
  a workspace it imports, a `package.json`, or `bun.lock`. Their two verdicts are the same whole run twice.
- **24 ran by file.** The seven laws took between 1.7 and 8.6 s between them by file, against 132 to 288 s whole (the
  longest whole runs shared the machine with another session's laws).
- **Every differing verdict is whole Failed, by file Passed, on a merge whose first parent already failed the law
  whole**: #1356, #1366, #1397, #1398, #1399, #1404, #1407, #1408 and #1409. The whole run refuses files the merge did
  not touch, for example `packages/access/host/test/OrganizationKeys.slow.test.ts` for `readonly` and `test-bodies` at
  #1399; the by-file run judges what the merge changed. On no merge whose main passed a law did the two differ.
- **No law with a by-file mode stays whole.** Each ran by file at least 15 times on a main that passed it. The other
  eighteen ledger laws have no by-file mode and run whole, as listed above.
- **A red main is found only by a whole run.** Once these laws run by file, a change that adds nothing wrong passes
  while main fails the law on other files. Until step 1's nightly run exists, nothing runs them whole on a schedule:
  `bun run beep check ledger-laws --mode whole` has to be asked for.

## Not checked

- The by-file mode in CI: nothing was pushed. On a pull request's run the base is the merge base with `origin/main`;
  a shallow checkout reads no base and runs every law whole.
- `check:changed` and the pre-push hook still run `ledger-laws:check` as turbo does, now in `chosen` mode; their
  time was not measured (step 5).
