---
type: Plan
title: Canonical Effect time, plan
description: Source inventory, boundary audit, decisions, migrations and verification.
---

# Plan

| Step | Work | Status |
| --- | --- | --- |
| 1 | Inventory the reference modules, Schema ranges and corresponding installed APIs | done [API inventory](API.md) |
| 2 | Trace product, platform, tooling and test surfaces, including Better Auth IDs and model verification | done |
| 3 | Settle compatibility, civil dates, enforcement and ownership through the decision dialog | done |
| 4 | Implement codecs and migrate callers, add regression tests for each boundary | done |
| 5 | Implement hook, trait and agreed DateTime enhancement | done |
| 6 | Repeat census, verify model and compatibility paths, run repository gates and record results | done |

Based on `7165aaad6`, the requesting branch's tip. An allowance day currently counts days since the Unix epoch.
A direct milliseconds decode changes the meaning of existing values by a factor of 86,400,000.

## Audit evidence

- [Usage, identity and the model host](USAGE-ACCESS-AUDIT.md)
- [Catalog, review and Inventory](CATALOG-AUDIT.md)
- [Platform and tooling](PLATFORM-AUDIT.md)
- [Calibration and cross-package trait review](TRAIT-CALIBRATION.md)

## Follow-through from independent review

The API inventory covers 110 public DateTime declarations, 60 public Duration declarations, and 40 public Schema
declarations in the selected sections and supplemental duration codecs. Its 57 additional private rows document
implementation details and identify which names an auditor can import.

The final review followed date constructors and parser calls, native Date and clock APIs, temporal names in primitive
schemas, unit conversions, timer and scheduler calls, and database/workflow writers. It traced candidates across
imports and manually examined the remaining native operations. The shared public Instant decoder now checks the
written Gregorian day and the presence of a zone before normalization. Possible readings of a spreadsheet date
carry validated UTC midnights through the import review. The cell text, proposal evidence, localized labels and
download remain in their established formats.

Remaining numeric or textual time uses include D1 parameters, JavaScript and browser picker APIs, OTLP, Git,
workbook serials, workflow journals, provider configuration and CLI output. The XLSX serial decoder implements the
1900 and 1904 workbook calendars, including the fictional serial 60. It can hand its caller an unresolved worksheet
value or a real resolved date. Input preservation and exact outbound formats are part of the audit.

The scratch probe measures work on the live monotonic clock. Its original whole-tree assertion surfaced a placeholder
JSDoc link in the comments law. Linking the actual referenced symbol restored the full probe. Both experiment tests
passed with `bun run beep scratch test ts-morph-probe`.


## Verification detail

- The final catalog Verify search passed in 342 seconds. The usage model proved eight rules and passed all seven Verify tests. Negative-epoch replay, exact rollover, kernel IDs and the local Durable Object HTTP and WebSocket paths are covered in the usage audit.
- A Chromium run of `bun run --cwd apps/inventory grid:keys` passed 96 cases at zero and forty milliseconds between keys. The suite types, commits, cancels and undoes edits and reads back the stored values.
- The separate scratchpad-wide `bun run beep scratch check` still reports two template mismatches and 17 TypeScript diagnostics. The two templates and their generator match the base revision byte for byte. Running the same compiler over an archive of the base scratchpad produced all 17 diagnostics and two additional native clock diagnostics, both removed in this change. The temporal probe itself passes.
- Verification uses local models, a local Durable Object, Miniflare R2, D1, Chromium and fixtures. Live production data, hosted provider state and deployment were outside the verification run.

## Closure

`bun run check` passed 666 of 666 tasks, including 363 local cache replays. `bun run check:changed` passed
666 of 666, including 134 local cache replays. The full loop included 2,831 CLI tests, 1,055 catalog domain tests
and 54 usage domain fast tests. The two runs overlap. The packet and all eight decisions resolved through
`bun run beep docs packet goals/canonical-effect-time`. The repository documentation and ledger checks passed.

The repeat census found no additional confirmed raw temporal operation in the owned application logic examined.
The advisory trait missed one historical ordinal comparison in both calibration runs. The schema hint, allowance
proofs and historical replay tests independently cover that class of error. The signed model sample, browser
journey scope and the local integration boundaries are documented in the accompanying audits. The generated
Alchemy patch and its component each contain three required single-space unified-diff context lines. The source
diff passes the whitespace check outside these patch files, and the reproducible patch and leave-one-out checks pass.
