---
type: History
title: Table schema companion links and paired review
description: The writer supplied 526 of 536 links and two readers examined every changed block.
---

# Table schema companion links and paired review

The package inventory covered 60 modules. The writer supplied 526 directions.
I wrote the remaining ten for `GroupedValue`, `PropertyLabel`, `TableKeep`,
`AnnotationProblem` and `TotalValue`. At the first reading the package inventory
resolved all 586 links with no missing directions or diagnostics. Removing JSDoc
left identical bytes in all 35 changed files.

## Reader evidence

The original file revisions below identify the saved ballots. Correcting a
commit trailer changed the first correction's commit ID from `4c43ab7619`
to `3d368fd4fa` without changing the tree. Each full report covers 536 blocks.
A pair may be reused when its input fingerprint stays the same.

| Revision read | New calls | Reader minutes | Newly paired blocks | Both requested an edit | Readers disagreed |
| --- | ---: | ---: | ---: | ---: | ---: |
| `fbe57109a5` | 26 | 16.71 | 212 | 26 | 10 |
| `4c43ab7619` | 78 | 42.71 | 482 | 48 | 29 |
| `d06820f700` | 74 | 37.93 | 484 | 14 | 34 |
| `e71496872c` | 70 | 34.85 | 476 | 13 | 9 |
| `a244ba4e15` | 58 | 30.81 | 426 | 1 | 6 |
| `8ccafd7cfc` | 2 | 1.02 | 7 | 0 | 1 |
| `ddb40a4bfd` | 2 | 0.25 | 1 | 0 | 0 |

The first run stopped partway through. I corrected 36 blocks after the
interruption, 77 after the next report and 48 after the following one. The
fourth report found 22 open blocks. I edited 21 in `f147d88cf6` and escalated
the remaining block after three unresolved rounds. The initial request to link
`CalendarDay` led to the UI component of that name in the documentation model,
although TypeScript bound the import to the date schema. Restoring the name
and import path as code led both readers to ask for that link again.

Through the fourth report, 248 recorded calls took 132.2 reader minutes.
The elapsed 200.85 minutes include building inventories, editing and resuming
after interruptions. Incomplete calls without saved ballots do not count.

## Final corrections

The orchestrator accepted a description of the actual Gregorian date limits
in `DateValue`. The required link to its encoded form remains. The [import
resolution problem](2026-12-22-package-merges.md#open-issue-with-imported-names)
is still open. The package inventory at `a244ba4e15` resolved 536 companion
links, 335 inline links and one other link across 60 modules, with no diagnostics.

The fifth report covered all 536 changed blocks. It left seven open, with
no escalations. I clarified which fields come from the shared column layout,
linked the recursive filter, connected metrics to their request and linked
the formatting cases, duration settings and failure reason. I checked the
base type against its thirteen tags and corrected the counts and cases.

To limit workstation load, I used the repository's structured review runner
on the seven edited blocks with their declarations and target excerpts.
Two isolated Claude Fable 5.2 sessions read the same input independently.
One reader asked for a direct link to the struct field that declares its
optional type. Two fresh readings of that block accepted the added link.

## Reconciliation before hosted CI

The fifth report still records its original seven findings. The two focused
rereads are separate ballots. I matched the 529 accepted blocks in that
report, six accepted revisions at `8ccafd7cfc` and the last revision at
`ddb40a4bfd` by file and block SHA-256 against the diff from `0fa313fc5b`.
All 536 changed blocks have two verdicts and none has an outstanding edit.
The combined local evidence has SHA-256
`9f0adf95091dc4061268be346179607346c9ce3b334c758730a95627c78e772e`.
Removing JSDoc still leaves identical source bytes in all 35 files.

Before publication the pilot used 310 saved reader calls and about 164.3 reader minutes.
Hosted CI checks the published revision. Recompute the workspace inventory
on the merged pilot before assigning the first wave.

## What hosted CI caught

[The documentation job](https://github.com/beep-effect/inventory-import/actions/runs/50982672901/job/157398180381)
at `e9b51d24d0` found no broken links. It reported ten layout violations in five
blocks and 37 schema leads that differed from their annotations. The prepublication
inventory checked destinations and the readers judged navigation. Neither ran the
layout and annotation laws. With local checks suspended, I left those checks to
hosted CI and had already spent the reader calls when the job ran.

I moved secondary paragraphs and links under **Details** and restored 36
annotation leads. The remaining annotation on `ValueTypeFieldType` incorrectly
promised a reference case. Neither the thirteen tags nor the encoded union
includes that case. I corrected the description to match the existing lead.
This changes the schema's visible description. Its members and validation
are unchanged.

The [lane plan](2026-12-22-review-lanes.md#before-either-reader-starts) now requires
fresh package findings and zero violations of both laws before paired readings.
For the next lane, add that prerequisite to the help for `docs fix links` and
`docs loop --changed-blocks`. The writer should point authors to DOC-2 and DOC-11
and tell them to put navigation below the annotation lead. This pilot leaves
the CLI unchanged.

At `45b45762b9`, beep-worker built a fresh table-schema model with 42 modules,
829 records and 886 links. The package findings contained zero `doc-layout`
violations and zero `doc-annotation-leads` violations. Both files listed the
42 modules. The workspace model build hit the worker memory limit twice.
The package extraction reported a missing target index for `apps/model` in
`doc-links`. Only hosted CI can confirm the complete workspace result for
this revision.

After both findings files were available, two isolated Claude Fable 5.2
readers reviewed the 41 revised blocks and the block with the corrected
annotation. Each read two batches of 21 blocks at `45b45762b9`. Both kept
all 42, with no disagreement or escalation. Four calls took 3.69 reader
minutes, bringing the pilot to 314 saved calls and about 168 reader minutes.
The combined record retains the 494 unaffected pairs and replaces 42 pairs.
Its SHA-256 is `85f91e8fe1981a45bc8fbcd16c6f47a8acef95eccb58ed297ebe52548611c058`.
