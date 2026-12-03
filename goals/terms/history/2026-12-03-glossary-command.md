---
type: History
title: The command that migrates the trade glossary
description: How to reproduce and check the glossary migration.
---

The hand-written glossary contains 48 trade entries. Run `bun run beep docs migrate-glossary` to preview
the migration and add `--write` to write the term files and regenerate the page. Each file keeps its entry’s
section, label, definition and mistake text. The generated glossary includes the 26 working words and shows
the broader and narrower terms from the same link.

After migration, `bun run beep docs glossary --write` regenerates the page from the term files.
`bun run beep docs check` reports a stale glossary. The migration runs against fresh main after the command
lands, so its pull request contains the generated files alone.

The command records the migration in the goal’s history after writing every trade term. The sweep check compares all 48 entries with the reviewed source. Once the sweep reaches main, later term edits are allowed and the page must match their current text. Restoring the old page makes the check fail.
