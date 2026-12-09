---
type: History
title: "Steps 5 and 15: the one edit hook, seen in an edit and timed"
description: What a real agent edit showed of `hook edit` repairing an import, and the time, processor time and memory of ten calls of it on the file step 3 used, taken on 2026-12-09 at main 889fb8b31 on a loaded workstation.
date: 2026-12-09
---

# Steps 5 and 15, the one hook after the fold

## Step 5: seen in a real agent edit

In a worktree at `main` 889fb8b31, the agent's Write tool wrote a new module in the CLI's source whose first line
was `import { Option } from "effect"` and whose one function called `Option.getOrElse` on an `Option.Option<number>`.

Read back from disk after the hook: the first line was `import * as O from "effect/Option"`, the type read
`O.Option<number>` and the call `O.getOrElse`. The hook's message ended "The hook changed this file after your edit:
it repaired its imports." It also refused the file, with exit 2, for `module-headers` (the module had no header,
which that law's fix does not write). The file was deleted after.

The record gained two lines for that one edit, 0.3 s apart: one with `fixEnd` `NotRun` and no law, one with `fixEnd`
`Settled` and `module-headers` at 0 fixed, 2 refused lines. Not looked into: which of the two processes wrote which
line (the settings start the program of the project's own checkout, which hands a file of another checkout to that
checkout's `hook edit`). If both are one call, the record counts an edit in a worktree twice.

Not seen: `sort-imports` or `type-imports` changing a file, and none of the seven new fixes writing in an edit.

## Step 15: what was run

On DankStation, in that worktree, on 2026-12-09 at about 02:34 UTC. The load average was 22.47, 25.03, 21.01 when it
began and 21.28, 24.54, 21.00 when it ended: about twice step 3's.

`hook edit` was run ten times, one process at a time, started as the settings start it and given step 3's payload
for step 3's file (236 lines, formatted, breaking none of the laws). Every call exited 0 and wrote nothing.
`/usr/bin/time` gave `%e`, `%U`, `%S` and `%M`.

## The figures

| Hook | Wall, median (least to most) | Processor, median | Largest resident set, median |
| --- | --- | --- | --- |
| `hook edit`, ten calls | 3.42 s (3.12 to 3.69) | 7.37 s | 753 MiB |

The hook's own record gives about 0.2 s of each call to the fixes and about 2.9 s to the whole.

## Why it is not 1.61 s against 3.42 s

Step 3's four hooks took 1.61 s one after another, at `main` 8760d26aa. That figure no longer describes the four:
`main` has moved four days and the machine was twice as loaded. So each older command was run once more, here, on
the same payload, straight after the ten:

| Hook, one call each on 2026-12-09 | Wall | Processor | Largest resident set |
| --- | --- | --- | --- |
| `laws format-hook` | 0.25 s | 0.32 s | 169 MiB |
| `hook defaults` | 0.37 s | 0.52 s | 144 MiB |
| `hook shapes` | 0.44 s | 0.65 s | 178 MiB |
| `hook idioms` | 2.55 s | 6.09 s | 679 MiB |
| The four, summed | 3.61 s | 7.58 s | |
| `hook edit` with an empty payload | 0.28 s | 0.36 s | 120 MiB |

`hook idioms` alone went from 0.83 s to 2.55 s between the two days.

Claude Code runs the hooks that match one edit at once
([how it runs them](2026-12-05-how-claude-code-runs-the-hooks.md)), so before the fold an agent waited for the
longest of the four, 2.55 s on this day, and the processor spent 7.58 s. After it, the agent waits 3.42 s and the
processor spends 7.37 s. On the same day and load the fold therefore costs the agent about 0.9 s more of waiting on
each edit and saves about 0.2 s of processor time. What it buys is that the formatter no longer writes the file
while the laws read it, and that the fixes are applied. It does not save the time the research expected, because
the time is in the idiom laws, not in starting four processes.

## Not measured

- Why `hook idioms` takes three times what it took on 2026-12-05: which law, or the load.
- More than one call of each older command on this day; a quiet machine.
- A file that breaks a law, or a larger file.
- The four older hooks started at once, as Claude Code started them: the 2.55 s is the longest of four calls made
  one after another.
