---
type: History
title: Grok Build capture and rebuild
description: Session directory scope, evidence and receipts for the Grok adapter in step 9.
date: 2026-12-03
---

Pass an absolute Grok Build session directory as `--grok-sessions` to `bun run beep agents capture`.
A session's `summary.json` must identify it and name a working directory in an enrolled clone.
The reader resolves percent-encoded working directory names and the `.cwd` metadata used for long paths.

The reader captures complete lines from `updates.jsonl` by byte offset and changed supporting text files
whole. It checks that each evidence path stays in the selected store without passing through a symbolic
link. The rebuild makes one `grok@1` session Witness from the summary and reports unread evidence.
The shared erase command can select a Grok Build session with `--harness grok`.

See the [upstream persistence format](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md#persistence-format).
