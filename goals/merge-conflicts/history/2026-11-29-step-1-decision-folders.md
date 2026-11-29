---
type: History
title: "Step 1: decision folders, the freeze, list and move"
description: What step 1 of the merge-conflicts goal built, and where it differs from the brief.
from: goals/merge-conflicts
---

# Step 1, 2026-11-29

Built on the branch `merge-conflicts/step-1-decision-folders`.

- **The freeze is part of `docs check`**, not a law with a script of its own: it adds no line to `package.json` and
  no name to the three `check` lines, which are the next conflict files on the census.
- **A frozen log is compared with a hash**, not with `main`: `packages/tooling/tool/cli/src/commands/Decisions/frozen.json`
  names the eight logs with the SHA-256 of each. The answer is the tree's alone, so it is the same on a branch, on
  `main` and in a checkout without history, and turbo may cache it. A log another pull request appends to before this
  one merges changes its hash on `main`: the pin is written again when this branch meets it.
- **`state`, not `status`**: `docs check` reads `status` under `explorations/` and `goals/` as a packet's.
- **A decision file needs no `description`**: its title is the decision in one line, and the validator's warning for
  it is dropped.
- **`decisions move` reads the log at `origin/main`** (`--base` names another), takes what the branch added from
  `git diff -U0`, and refuses a log in which a line was removed or added outside a whole new entry: nothing is
  written for that log. An entry's date is the one its heading names, else today's. Two entries with one title get
  `-2`.
- **Verdicts**: `VERDICTS.md` is frozen with the others and `move` writes its added entries to `verdicts/`, named
  by date and slug as decisions are. The brief's `<row>-<lane>` name is not built: `docs check` holds no rule for a
  `verdicts/` file's name.
- Not built here: nothing reads a decision's `reversal`.
