---
type: History
title: The absolute companion check and the remaining review evidence
description: Hosted checks found no missing directions. Earlier package edits still need paired verdicts on their final text.
---

# The absolute companion check and the remaining review evidence

## Resumable reviews and the access pilot

The [receipt fixtures](2026-12-16-review-receipts.md) passed in [#1984](https://github.com/beep-effect/inventory-import/pull/1984).
They cover missing answers, unchanged decisions, interruption, changed targets, new modules and a rerun
with no work. The [access pilot](2026-12-16-access-pilot.md) started with 687 items and 43 disagreements.
After integration, the [final reading](2026-12-17-access-integration.md#verification-after-the-six-edits)
recorded “no exclusions, open findings or escalations” for 800 items. Both readers kept all six corrections.
All four required checks passed on [#2122](https://github.com/beep-effect/inventory-import/pull/2122).

## Package repairs

The [December 22 record](2026-12-22-package-merges.md) lists the earlier package merges and their branch
checks. It confirms all 92 semantic web destinations and the final paired reading of 70 documentation
model blocks. The [table-schema pilot](2026-12-22-table-schema-pilot.md) retained 494 pairs and replaced
42 after corrections. The [first wave](2026-12-22-wave-one.md) matched 2,308 pairs of Keep decisions.
The [second wave](2026-12-22-wave-two.md) recorded 8,740 Keep decisions for 4,370 blocks.

| Work | Pull request | Merge | Hosted evidence |
| --- | --- | --- | --- |
| Review batch scope | [#2077](https://github.com/beep-effect/inventory-import/pull/2077) | `796d008c4c` | [21 passed](https://github.com/beep-effect/inventory-import/actions/runs/49891988433) |
| Merged receipt comparison | [#2205](https://github.com/beep-effect/inventory-import/pull/2205) | `0fd0ed5349` | [5 passed](https://github.com/beep-effect/inventory-import/actions/runs/50766136895) |
| Review scope | [#2266](https://github.com/beep-effect/inventory-import/pull/2266) | `f4f27d3d94` | [5 passed](https://github.com/beep-effect/inventory-import/actions/runs/50933528205) |
| Package history | [#2295](https://github.com/beep-effect/inventory-import/pull/2295) | `b69b21c091` | [5 passed](https://github.com/beep-effect/inventory-import/actions/runs/50969317862) |
| Changed blocks | [#2276](https://github.com/beep-effect/inventory-import/pull/2276) | `0fa313fc5b` | [20 passed](https://github.com/beep-effect/inventory-import/actions/runs/50968765176) |
| Table schema | [#2300](https://github.com/beep-effect/inventory-import/pull/2300) | `6c6fa637d2` | [28 passed](2026-12-22-wave-one.md) |
| Wave one | [#2303](https://github.com/beep-effect/inventory-import/pull/2303) | `23d774789c` | [31 passed](https://github.com/beep-effect/inventory-import/actions/runs/51011866280) |
| Wave two | [#2310](https://github.com/beep-effect/inventory-import/pull/2310) | `528a0ba632` | [31 passed](https://github.com/beep-effect/inventory-import/actions/runs/51460098662) |
| Waves three through five and deferred files | [#2324](https://github.com/beep-effect/inventory-import/pull/2324) | `76e7603d16` | [31 passed](https://github.com/beep-effect/inventory-import/actions/runs/51532168338) |
| Absolute check | [#2326](https://github.com/beep-effect/inventory-import/pull/2326) | `d305f56813` | [21 passed](https://github.com/beep-effect/inventory-import/actions/runs/51544776845) |

The [combined repairs](2026-12-24-combined-repairs.md) matched two Keep decisions to each of 1,892 retained
blocks across 388 TypeScript files. All 2,217 links in those exports resolved. CI rejected edits to two
deployed caller fixtures, so the branch restored both. That left six directions in `mcp.ts` and two in
`page.ts` under `apps/inventory/test/server/supported`.

## Absolute check

The [inventory rule](../../../packages/tooling/tool/cli/src/commands/Docs/DocInventory.rules.ts) reports those
modules as “Frozen deployed caller contract”. CI requires the deployed requests and responses to stay
byte-for-byte identical. The inventory at `1b930d0074` counted 7,344 modules, 138 exclusions and zero
missing directions. Only three historical Markdown link destinations changed on the way to `c09d07f402`.

The [hosted documentation job](https://github.com/beep-effect/inventory-import/actions/runs/51544776845/job/159303301082)
ran the workspace law at that head. All 243 tasks passed. The job reported the following counts.

```text
doc-links: 0 places
doc-links companions (workspace): 0 missing, 2 repeated, 4 deferred.
```

The repeated destinations are advisory. The four deferred diagnostics concern external aliases in the
[Bombadil experiment](2026-12-17-access-integration.md#workspace-inventory-at-the-merge).
The [workspace gate](../../../packages/tooling/tool/cli/src/commands/Laws/DocCompanionLinks.task.ts)
still refuses incomplete evidence for a candidate pair. The [CLI cases](../../../packages/tooling/tool/cli/test/DocCompanionLinks.test.ts)
remove the main ref, reject an existing gap, accept its repair and reject a fresh missing reverse link.
They also check the same incomplete pair inside the frozen folder and in a sibling. The
[first CLI group](https://github.com/beep-effect/inventory-import/actions/runs/51544776845/job/159303300985)
and [second CLI group](https://github.com/beep-effect/inventory-import/actions/runs/51544776845/job/159303300945)
and the [aggregate check](https://github.com/beep-effect/inventory-import/actions/runs/51544776845/job/159311534749)
passed. These are the hosted checks for step 4.

## Remaining review evidence

The [December 20 host verification](2026-12-20-agent-briefings-host.md#verification-at-ceca3e5d80)
covered nine items before the [witness edits](2026-12-21-witness-reread.md). That later record and
the [kit description](2026-12-21-kit-description-reread.md) both say “The edited blocks still need
independent verification.” The [IRI](2026-12-21-iri-links.md), [N3](2026-12-21-n3-links.md),
[usage contract](2026-12-21-usage-contract-links.md) and [semantic web](2026-12-21-semantic-web.md)
records also leave review of the edited revisions open.

The [GitHub commands](2026-12-21-github-commands.md) and [record ingest](2026-12-21-record-ingest.md)
reports account for the original subjects. They do not establish two final verdicts for each changed
block. Recover the paired readings for these eight packages or obtain fresh readings of any unmatched
edits. Match the file, declaration and block digest, including changes made after a merge queue failure.
The [earlier comparison](2026-12-21-merged-links.md) also includes unchanged items. Apply the
[revised scope](../../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md)
to the access receipts before counting any mismatches as outstanding. Step 3 stays open.
