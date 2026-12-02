---
type: History
title: "Step 7, part 9: text read by hand (C09)"
description: Twenty-five of C09's 45 places moved to a codec, a kit or a union, a shared jsoncOf and a new Turbo.schema.ts among them; twenty kept with the orchestrator's reasons.
from: goals/schema-and-unions
---

# Step 7, part 9, 2026-12-01

C09 is the CLI's text read by hand: JSON with comments, turbo's task keys and inputs, `bun.lock`, frontmatter,
Markdown tables, a validator's report, log lines. Part 9 settles all 45 of its open lines: 25 moved, 20 kept.

**Moved, 25 lines.** The larger changes:

| Lines | What it is now | File |
| --- | --- | --- |
| 3, 151, 378 | `jsoncOf(schema)`: comments blanked and trailing commas dropped in the codec. `decodeJsonc` moved beside it, and the hand loop `stripJsonc` is gone | `Text.schema.ts` |
| 37, 38, 39, 72, 202, 349 | `TurboTaskKey` (`Root`, `InPackage`, `Every`) and `TurboInputText` (`Reads` or `TakesOut` of `Default`, `FromRoot`, `Local`), with `rootTaskOf` | `Turbo.schema.ts` (new) |
| 354 | `bun.lock` decoded through a `BunLock` schema; a resolution is the first item of an entry | `PatchesRead.task.ts` |
| 85 | A decision's fields read through the shared `Frontmatter` codec | `Decisions.rules.ts` |
| 103, 105 | `MarkdownTableRow` for a row; pattern checks for the rule row and the Status heading | `PlanStatus.check.ts` |
| 97, 99, 101 | A `Bundle` kit, and one `ReportLine` union each line of the validator's report is decoded into once | `Okf.check.ts` |
| 52 | `LogChoice` (`Owned`, `Given`, `Latest`), decided once from the arguments | `CheckRunner.task.ts` |
| 55 | `LineKind` kit; what is a diagnostic, and its rank, are its `match` | `CheckSummary.task.ts` |
| 402 | `EndedLogLine`: the LOG.md line's reader and writer as one codec, its encode `logLine` | `Scratch.task.ts` |

The others: a regular file's type byte (25), a `<folder>/**` glob (193), `TestStatus.is` (342), a trim HeaderText
already does (345), the `Upstream` field as a union of its two cases (348). Line 84 was done already by part 5's
`LogName.match`.

**Kept, 20 lines** (the orchestrator's choice, 2026-12-01,
[decision](../decisions/2026-12-01-part-9-keeps-twenty-lines.md)). Six keep bytes already written: the hash in
`bun.lock` (17), the tar header (24), the decision file (88), NOTE.md (404, 405) and the vendored files' first line
(417). One keeps a sentence the person reads (82). Thirteen would only wrap a function (51, 53, 54, 56, 86, 87, 98,
147, 301, 315, 317, 334, 353).

`ledgers/unions.json` now lists 17 files where it listed 18.

No value, branch or sentence changed for a valid input. On this checkout, before and after: `bun run docs:check`
prints the same (with and without `--verbose`), `bun run beep decisions list` prints the same, and `bun run
patches:check` passes reading the real `bun.lock` through its schema. A file a codec now reads that does not decode is
refused as before, with the schema's words for why.
