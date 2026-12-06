---
type: History
title: "Step 4: how Claude Code runs the edit hooks"
description: What Claude Code's hooks reference says on 2026-12-05 about several hooks on one edit, a hook's exit codes and output, and a file a hook rewrites; the four hooks run at once, so the formatter writes while the three laws read.
date: 2026-12-05
---

# Step 4, how Claude Code runs the edit hooks

Read from Claude Code's [hooks reference](https://code.claude.com/docs/en/hooks) and
[hooks guide](https://code.claude.com/docs/en/hooks-guide) on 2026-12-05. The reference is long and its
section on a PostToolUse hook's decision was not read whole, so each "not documented" below means "not found".

## What the reference says

| Question | Answer |
| --- | --- |
| Several hooks match one edit | "When an event fires, Claude Code runs the matching hooks in parallel." No order is stated. |
| Exit 0 | The model never sees the hook's stderr. JSON on stdout is applied. |
| Exit 2, after the tool ran | The hook's stderr is shown to the model; the edit stands. |
| Any other exit | An error that blocks nothing. |
| What reaches the model on exit 0 | `hookSpecificOutput.additionalContext`, placed next to the tool's result and read on the next request. |
| `systemMessage` | A warning shown to the person. Whether the model reads it is not documented. |
| A hook rewrites the edited file | Not documented: neither whether the change on disk is noticed nor whether the next edit of the file is refused. |
| Timeout | 600 s for a command hook unless its `timeout` says otherwise. |

## What follows for the goal

- **The four hooks race today.** `laws format-hook` writes the file while `hook defaults`, `hook shapes` and
  `hook idioms` read it, in no stated order. A law may judge the text before the formatter wrote, and name a line the
  file no longer has. The one hook formats first and judges what it wrote, so the race goes with the fold.
- **The time to compare is the longest of the four, not their sum.** Run at once, the four cost the person about
  0.83 s of waiting (`hook idioms`) and 2.41 s of processor time
  ([the measurement](2026-12-05-the-hooks-before-the-fold.md)). Step 15 compares the one hook's wall time with
  0.83 s and its processor time with 2.41 s.
- **The notice that a fix changed the file goes in `additionalContext`,** on exit 0, where a refusal is not also
  due. With a refusal (exit 2) the notice is a line of the same stderr.
- **Whether the next edit is refused after a fix is to be seen, not read.** Step 5's proof in a real agent edit
  covers it: edit a file, let the hook repair an import, edit the same file again without reading it, and write
  down what the harness said.
