---
type: History
title: "Step 8: the lines of a merge conflict are refused"
description: The conflict-markers law Benjamin added to the merge-conflicts goal, what it reads, its Markdown exemption, and how it was proved.
from: goals/merge-conflicts
---

# Step 8, 2026-11-29

Added to the goal on Benjamin's word, through the orchestrator: main held a conflict's lines in a comment of
`packages/tooling/tool/cli/src/Root.command.ts`, and every check passed (removed by pull request 262). Built on the
branch `merge-conflicts/conflict-markers-law`.

- **`beep laws conflict-markers`** (`conflict-markers:check`, in the three `check` lines) asks `git grep` for every
  file git would commit, tracked or new, text only: a line that opens a side (seven `<` and a space), the base's side
  of a three-way conflict (seven `|` and a space), the line between (seven `=` alone) or the close (seven `>` and a
  space). It names the file and line.
- **Markdown may quote them**: a `.md` or `.mdx` file is read again, lines inside a fenced code block (three backticks
  or three tildes) are not read, and seven `=` alone counts only between an opening line and its close, since outside
  one it is a heading's underline.
- **The law's own files hold none of the lines**: the pattern is written with counts (`<{7} `), and the tests put
  the markers together at run time.
- **Proved**: the law's tests (`test/ConflictMarkers.test.ts`, three) pass, refuse a conflict in a comment, in a new
  file and in Markdown outside a block, and pass one quoted in a code block. Planted by hand at lines 3, 6 and 8 of
  `Root.command.ts`, `bun run conflict-markers:check` failed and named the three lines; restored, it passes on main.
