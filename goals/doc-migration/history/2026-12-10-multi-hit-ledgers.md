---
type: History
title: The multi-hit provenance and path rows
description: What was left of step 2's ledgers once the one-hit rows went, counted per package and folder, and the slices that clear it.
---

# The multi-hit provenance and path rows

Measured on `main` at `57068d9940`, after [the one-hit rows](2026-12-10-one-hit-ledgers.md) went. The root parts of
`comment-paths.json` and `provenance.json` are `{}`; every row left is in one package, `@beep/repo-cli`, whose two
ledgers name 131 files.

| Package | Folder | Files | Paths | Provenance |
| --- | --- | --- | --- | --- |
| `@beep/repo-cli` | `src/commands/Laws` | 25 | 157 | 77 |
| `@beep/repo-cli` | `src/commands/Laws/internal` | 23 | 85 | 67 |
| `@beep/repo-cli` | `src/commands/Mutants` | 4 | 15 | 3 |
| `@beep/repo-cli` | `src/commands/Pr` | 8 | 14 | 14 |
| `@beep/repo-cli` | `src/commands/Release` | 1 | 1 | 4 |
| `@beep/repo-cli` | `src/commands/Scratch` | 2 | 4 | 4 |
| `@beep/repo-cli` | `src/commands/Vendor` | 1 | 3 | 0 |
| `@beep/repo-cli` | `src/commands/VersionSync` | 1 | 6 | 0 |
| `@beep/repo-cli` | `test` | 64 | 112 | 102 |
| `@beep/repo-cli` | the two vitest configurations | 2 | 2 | 0 |
| | **Total** | **131** | **399** | **271** |

The counts were taken with a throwaway reader outside the repository that applies the two laws' patterns to the
comments `oxc-parser` gives. It agreed with both ledgers on every file, so a file it reads at zero is one the laws
read at zero.

## The slices

Each slice clears its files whole and takes their keys out of both ledgers, since a ledger holds a file's exact count
and a file at zero with a key still listed fails.

1. The command folders other than `Laws` and the two vitest configurations: 19 files.
2. `src/commands/Laws/internal`: 23 files.
3. `src/commands/Laws`: 25 files.
4. to 6. `test`: 64 files, in three slices.

A comment that cited a decision with a file of its own now ends in its `decision:` pointer, and the decision's
`governs:` names the file. A citation of a frozen log's entry, which has no file, was dropped and the reason stayed,
as in the one-hit slice. No decision file was added.

## Where the slices stand

All six slices were written on 2026-12-10, each stacked on the one before, since they lower the same two ledger
files: #1704 (commands), #1705 (`Laws/internal`), #1706 (`Laws`), #1707, #1708 and the sixth (`test`, in three
parts). With the sixth, both ledgers of `@beep/repo-cli` read `{}`, like the root parts, and every pointer the slices
wrote names a decision whose `governs:` lists its file. The step is done when the last of them is on `main`; the
empty ledger files go with step 6.

## Closed

The six slices are on `main`: #1704, #1705, #1706, #1707, #1708 and #1709, the last merged on 2026-12-11. Step 2 is
done. The empty ledger files stay for step 6.
