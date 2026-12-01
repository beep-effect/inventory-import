---
type: Decision
title: "Wire moves to @beep/schema as a local file"
date: 2026-12-01
state: answered
---

`packages/kernel/src/Wire.schema.ts` holds `nullAsNone`, `absentAsNone` and `emptyWhenLeftOut`. It names nothing of
the product. 32 files in 6 packages import it. `@beep/schema` is vendored from beep-effect, and its `vendor.json` has
a `local` list for files written here. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: how does Wire get into `@beep/schema`?
- Answer: "Local file now, upstream after (Recommended)". The file moves to `@beep/schema`, listed under `local`.
  The import lines change. No stored row and no wire shape changes. It is then offered to beep-effect, and the local
  entry goes when the file is vendored back.
- Rejected: upstream first (Wire stays in the kernel until beep-effect has it). A foundation package of our own (one
  more package for three functions).
- Under [the kernel holds shared language only](2026-12-01-the-kernel-holds-shared-language-only.md).
- Reverse: move the file back and restore the import lines.
