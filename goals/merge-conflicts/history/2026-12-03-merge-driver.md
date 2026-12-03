---
type: History
title: "Step 14: the merge driver, and the count through it"
description: What `beep conflicts merge` does with a plan and a generated page, how a clone registers it, how the census counts through it, and the count again.
from: goals/merge-conflicts
---

# Step 14, 2026-12-03

Built on Benjamin's answer (the decision `2026-12-03-a-merge-driver-for-plans-and-generated-pages.md` in the packet's `decisions/`, pull request 872),
on the branch `merge-conflicts/merge-driver`.

## What the driver does

`.gitattributes` gives `goals/*/PLAN.md`, `docs/commands.md` and `docs/map.md` the driver `merge=beep`. Git runs
`bun run beep conflicts merge %O %A %B %P` for each such file that both sides changed.

- **A plan.**
  - The tables cut out are the ones whose heading row each of the three sides has exactly once, and whose rows each
    have a first cell of their own. A table only one side has, or one that repeats a first cell, stays in the prose.
  - Each cut table's rows are taken out, and a marker line holds their place. `git merge-file` merges what is left:
    the prose, the headings and the rules.
  - Each table is merged row by row, a row known by its first cell. A row one side changed is taken. A row one side
    added is kept. Rows both sides add are placed in the order of their steps.
  - A row both sides changed is merged cell by cell. A cell both sides changed differently leaves the row between
    git's markers, and the driver exits 1, which git reads as a conflict.
  - When a marker lands inside a conflict of the prose, the whole file is merged by `git merge-file`, as git would
    have merged it.
- **A generated page.** It is never merged as text. This side's page is kept, and a note on standard error names the
  command that writes it again. `docs:check` refuses the page until that command is run.
- The driver writes nothing on standard output, since `git merge-tree` prints its answer there and the census reads it.

One rule goes past the answer's words: a row both sides changed in different cells (one its words, the other its
status) merges, rather than conflicting. It changes no cell either side wrote.

## Registration

`bun run beep conflicts install` writes `merge.beep.name` and `merge.beep.driver` into the clone's git configuration,
which all its worktrees share. The root's `prepare` line runs it, so `bun install` registers it once per clone. It
writes the same values each time, and outside a git clone it writes nothing. The README says so under "Run it".
GitHub's merge button does not run the driver, since GitHub has no such configuration.

## The census counts through it

`git merge-tree` runs a merge driver: a probe on `c05870b4` with a driver named only by `-c` called it once, for
`goals/ci-speed/PLAN.md`. The census now names the driver on each replay (`-c merge.beep.driver=…`). It reads
`.gitattributes` from the checkout it runs in, so every merge in history is replayed as a clone registered today would
merge it.

## The count again

Run on the branch, at main `5404f0b5`:

- **`bun run beep conflicts census --after eece0638 --limit 50`**: **OK**, none of the 50 merges conflicted in
  bookkeeping only. `c05870b4` now merges clean, and its plan comes out byte for byte as the person resolved it by hand.
- **`--limit 200`**: 5 of 200, down from 10, and none of the five is a plan or a generated page:
  - `56ace102`: `packages/catalog/domain/turbo.json`;
  - `450a7b05`, `056e7b65`, `5b47654a`: `docs/architecture.md` and `docs/standards/tables.md`, prose of stacked
    drizzle lanes;
  - `2ad9b61b`: `explorations/documentation/README.md`, a packet's index of research, which is no plan.

  The decision left `turbo.json` and stacked lanes out, and the packet index is outside the attributes.
- **Each of the nine replayed.** Four now merge clean, each identical to what was committed:
  - `c05870b4` and `30472d01`: `goals/ci-speed/PLAN.md`;
  - `f730d5dd`: `goals/reference-grade/PLAN.md`, where one side's new table stays in the prose;
  - `450a7b05`: `goals/drizzle/PLAN.md`; the merge's two docs pages still conflict.

  `f606d881` and `cef7eec3` keep this side's `docs/commands.md`, and that page needs `docs commands --write` after
  the merge.
