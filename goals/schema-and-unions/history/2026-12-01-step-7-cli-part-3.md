---
type: History
title: "Step 7, part 3: the CLI reads a tool's answer through its codecs"
description: The first part of the CLI's places, cluster C01's plain splits and trims, moved onto the readers of Text.schema.ts, and what it left for part 4.
from: goals/schema-and-unions
---

# Step 7, part 3, 2026-12-01

The CLI took a tool's answer apart by hand: `A.filter(Str.split("\0")(stdout), Str.isNonEmpty)` for a `-z` list,
the same on `"\n"` for lines, and `Str.trim` on a one-line answer or on the reason a tool gave. Part 1's codecs read
those (`NulEntries`, `ToolLines`, `ToolLine`), but no caller could call them: `S.decodeSync` is refused, a
`getOrElse` after `S.decodeOption` counts as a default, and `Effect.orDie` is banned.

[The decision](../../../explorations/ideal-architecture/decisions/2026-12-01-the-cli-reads-a-tools-answer-through-one-reader-per-codec.md)
put one reader beside each codec in `packages/tooling/tool/cli/src/Text.schema.ts`: `readEntries`, `readLines` and
`readLine`. Each decodes once and answers the impossible `SchemaError` with `Effect.die` of `Undecodable`, the CLI's
named defect (`Cli.errors.ts`). The option named a fourth, `saidOf`, for standard error: it is `readLine`, since a
trimmed reason and a trimmed line are one codec. The private `entriesOf` already in the file kept its name, so the
readers are `read*`.

**Moved: 37 lines of C01**, each a caller inside an `Effect.fn` that now `yield*`s a reader: 2, 7, 8, 10, 28, 32, 34,
40, 47, 64, 66, 119, 136, 141, 152, 156, 180, 181, 187, 189, 196, 221, 227, 231, 275, 277, 278, 281, 283, 284, 332,
355, 356, 358, 369, 384 and 420. A few small sync helpers became effects to read through a reader: `Ci.task.ts`'s
`showStderr`, `ledger.ts`'s `unread`, and the `dual` stop-makers `failed` (`DatabaseDump.task.ts`) and `opFailed`
(`InfraSetup.task.ts`), whose type was already an `Effect`. Line 384's notes text at `Release.task.ts:795` is the
release-notes file's own prose, not a tool's answer, and stays as it is.

No value changed for an answer a tool gives. The one difference: `listed.ts`'s `listPresentFiles` and the laws that
filtered a `-z` list with their own predicate no longer offer that predicate the empty string after the last NUL.
Every predicate there refused it already (an extension or a path test), so no list changed. The CLI's 2,014 tests
pass.

**Part 4, what is left of C01: 32 lines.** They parse a record out of an answer, so each wants a schema of its own
beyond the three codecs:

- git log, ls-remote, status, diff and cat-file lines read into fields: 21, 46, 60, 76, 280, 359, 370, 371, 386 and
  387.
- grep hits and tool reports read by regex: 178, 185, 186, 197, 214, 344, 357, 385, 393 and 415.
- A number or a flag read from a line: 110 (`id -u`), 374 (`beep.provenance.titles`) and 376 (`SessionSources`).
- Pure rules files, which keep their line with the `schemaSync` reason unless their caller decodes first: 75
  (`Conflicts.rules.ts`), 120, 122, 125 and 126 (`InfraSetup.rules.ts`).
- A path's kind ending, which goes with C04's `RepoPath`: 200, 203, 288 and 325.
