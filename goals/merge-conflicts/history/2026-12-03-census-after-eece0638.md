---
type: History
title: "Step 7: the count after step 13's merge"
description: The census over the 50 merges after eece0638, what it named, each conflict's cause, and why step 7 stays doing.
from: goals/merge-conflicts
---

# The count after `eece0638`, 2026-12-03

Run at main `f514d4dc`, in a fresh worktree, with 238 merges after `eece0638` (145 on main's first-parent line).

- **`bun run beep conflicts census --after eece0638 --limit 50`**: **fails, 1 of 50** conflicted in bookkeeping only.
  - `c05870b4` (2026-12-03 02:08, origin/main merged into `ci-speed/fold-side-by-side`, #735's branch):
    `goals/ci-speed/PLAN.md`. Two lanes of ci-speed each changed only a status cell, on rows next to each other:
    #733 (`52f598da`, step 15's readings) set row 15 to `done`, and #735's branch set row 16 to `doing`. Git takes a
    change to two adjacent lines as one conflict, so the two edits the plan law allows (a status cell, row by row)
    still collide. It is the cause the one-word status and the plan law (steps 2 and 11) left: they removed prose and
    counts from the cell, not the adjacency of the cells.
- **The verdict**: the step does not pass. Step 7 stays `doing`, and the SPEC's last item stays open.

## The 150 merges after the window

`--limit 200` names 9 more, all on 2026-12-03, none in a log, a ledger or a generated test. Each, by its cause:

- **Two status cells on adjacent rows**, as above: `f730d5dd` (`goals/reference-grade/PLAN.md`, rows 8 and 9: the
  mutants lane against step 9's table).
- **Two rows added at the same end of a list**: `30472d01` (`goals/ci-speed/PLAN.md`, step 18 and step 19, each
  added as the table's last row) and `2ad9b61b` (`explorations/documentation/README.md`, research 12 and 13 each added
  as the index's last line). The plan law lets a branch add a row; two branches adding one each at the end conflict.
- **The generated `docs/commands.md`, changed on both sides**: `f606d881` (drizzle step 3's law against root-scripts
  steps 2 and 4, both changing the `bun run check` row) and `cef7eec3` (doc-standard step 8's laws against
  root-scripts step 6, which widened what the page is generated from). Both sides regenerated the same rows; the
  merge cannot take either and must regenerate.
- **A package's `turbo.json`**: `56ace102` (`packages/catalog/domain/turbo.json`): root-scripts step 2 moved the
  laws' tasks while ci-speed step 17 added an `env` name and rewrote the comment above it, on the same task.
- **Stacked lanes of one goal**: `450a7b05` and `5b47654a` (`docs/architecture.md`, `docs/standards/tables.md`,
  `goals/drizzle/PLAN.md`): drizzle step 2 merged into step 4, and step 5 against the rule standard's `Check:` lines;
  prose two lanes of one goal and one standard both rewrote. `056e7b65` is the same pair of drizzle lanes again.

Of the four causes the window ended on in the step 7 notes (generated pages, plan prose, ledgers, the plan law's false
red), ledgers and plan prose do not appear. Generated pages do, twice, in the one page still generated whole and
committed. The new cause is adjacency: two allowed edits, a status cell or an added last row, a line apart.

## What would make it pass

None is built: each changes a rule, so each is Benjamin's (the hand-back's **Needs Benjamin**).

- A merge driver for plan tables and generated pages (`.gitattributes` naming a `beep conflicts merge` command): a
  plan's table merged row by row by its step number, taking the side that changed a status cell and both sides' added
  rows in number order; a generated page regenerated. It would settle the 50-merge window and five of the nine after it, if the census replays merges with the driver too (not checked).
  The driver runs only in a clone that registers it (`git config merge.<name>.driver`), so `beep` would register it,
  and GitHub's own merge button does not run it.
- The acceptance read as "no conflict git or a registered driver cannot settle", or a bound such as one in 50.
- The goal closed as it stands, with adjacency named as the rest and a goal of its own for the driver.
