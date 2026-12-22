---
type: History
title: Package link edits and their merge checks
description: Ten package changes reached main, including the Google Workspace review record. The workspace resolver also checked the RDF destination.
---

# Package link edits and their merge checks

Each run below passed on the branch head and the repository gate admitted
that head to the merge queue. During the queue drain on December 22, the
orchestrator merged #2237, #2246, #2248, #2250, #2251 and #2283 at their pinned
heads using the temporary admin bypass. The run links for those six establish
branch checks only. I verified each head in the ancestry of main at `e2a0188f7c`.

For TypeScript edits I removed JSDoc from both versions and compared the
remaining bytes. They matched. The Google Workspace change recorded the
[earlier driver review](2026-12-21-google-workspace-links.md).

| Package or change | Pull request | Head | Branch checks | Merge |
| --- | --- | --- | --- | --- |
| Witness reads | [#2237](https://github.com/beep-effect/inventory-import/pull/2237) | `449de2321c` | [50924167545](https://github.com/beep-effect/inventory-import/actions/runs/50924167545) | `21d1978018` |
| Status pill | [#2240](https://github.com/beep-effect/inventory-import/pull/2240) | `443c32f17d` | [50924347942](https://github.com/beep-effect/inventory-import/actions/runs/50924347942) | `701b2f53bf` |
| N3 | [#2242](https://github.com/beep-effect/inventory-import/pull/2242) | `b49f61816b` | [50924544862](https://github.com/beep-effect/inventory-import/actions/runs/50924544862) | `5e2361d8c1` |
| Usage contract | [#2246](https://github.com/beep-effect/inventory-import/pull/2246) | `f3807935c0` | [50939185624](https://github.com/beep-effect/inventory-import/actions/runs/50939185624) | `a151bcbba9` |
| Documentation model | [#2247](https://github.com/beep-effect/inventory-import/pull/2247) | `9e64ae14f0` | [50924682699](https://github.com/beep-effect/inventory-import/actions/runs/50924682699) | `15f3ae1586` |
| GitHub commands | [#2248](https://github.com/beep-effect/inventory-import/pull/2248) | `17da5a70b7` | [50939126579](https://github.com/beep-effect/inventory-import/actions/runs/50939126579) | `33108b2efe` |
| Google Workspace | [#2249](https://github.com/beep-effect/inventory-import/pull/2249) | `dc4b0b2956` | [50924741517](https://github.com/beep-effect/inventory-import/actions/runs/50924741517) | `86398be4bb` |
| IRI | [#2250](https://github.com/beep-effect/inventory-import/pull/2250) | `6f6295c681` | [50924789406](https://github.com/beep-effect/inventory-import/actions/runs/50924789406) | `d512cc98d7` |
| Record ingest | [#2241](https://github.com/beep-effect/inventory-import/pull/2241) | `d55f4162e8` | [50924348127](https://github.com/beep-effect/inventory-import/actions/runs/50924348127) | `3ce1d5831e` |
| Semantic web | [#2251](https://github.com/beep-effect/inventory-import/pull/2251) | `841aee3364` | [50924821780](https://github.com/beep-effect/inventory-import/actions/runs/50924821780) | `2e7839e1db` |
| Documentation model reread | [#2283](https://github.com/beep-effect/inventory-import/pull/2283) | `4e0b1befd9` | [50946588696](https://github.com/beep-effect/inventory-import/actions/runs/50946588696) | `e2a0188f7c` |

## Links that pointed outside the file

The scratchpad test in [the first GitHub commands merge group](https://github.com/beep-effect/inventory-import/actions/runs/50935310195)
caught two reciprocal references. Neither module had the other declaration in scope.
The same references affected the record ingest merge group. I restored the two
plain code names and did the same for four references in the usage contract.
Neither package gained an import.

## Semantic web

The earlier package inventory resolved 91 links. Its interrupted workspace check
left one destination open. At `841aee3364` I checked the import, RDF subpath
export and declaration of `makeSemanticSchemaMetadata`. The workspace inventory
resolved that link to `RootDeclaration:Value:@beep/rdf/SemanticSchemaMetadata.makeSemanticSchemaMetadata`.
All 92 links across the 11 semantic web files resolved with no missing directions.
That inventory covered 7,252 modules and 133 exclusions and reported four diagnostics
elsewhere. Its SHA-256 was `f93ff7142c51cfd80ca61778d622982cb268058c0bc4e403865ecfc856cd0aea`.

## Documentation model

Two isolated readers checked the 70 blocks that changed from `9392768b38`.
Both requested a link from `DocAbout` to `DocAboutVia` on `9e64ae14f0`.
On `f453bebf02` they both wanted the registered module endings and the import
styles. One also asked where the model records whether a role was generated or
written. I added all three links, including the one to `DocCategorySource`.

At `5d3f071102` all 70 blocks had two verdicts and no missing directions,
open findings or escalations. The three passes took 8, 6 and 6 calls.
Both rereads reused the two responses for the file whose text stayed the same.
The final report's SHA-256 was
`89878668989ecd4ac578206bb43666f19d061348aa1d00dc2ef3df3fa678104e`.

## Inventory after the merges

At `e2a0188f7c`, `bun run beep docs link-inventory` counted 7,255 modules,
133 exclusions and four diagnostics across 120 owners. The inventory still
listed 9,116 missing directions across 68 owners, including 536 in table-schema.
Its SHA-256 was `6ee9bc162d575442019936c1b9d2462143a438f501b09e1ceb8437ae4c446260`.

The documentation model files on main matched the accepted revision byte for
byte. Neither the documentation model nor semantic web had a missing direction.
The workspace still needs the remaining edits and the final reconciliation of
changed blocks with both readers' receipts.

## Open issue with imported names

During the table-schema review at `e71496872c`, the documentation model resolved
`CalendarDay` in the `DateValue` block to the unrelated UI component
`@inventory/ui/components/calendar.CalendarDay`. The [source import](../../../packages/foundation/modeling/table-schema/src/Value.ts#L16)
comes from `@beep/schema/LocalDate`. The [schema declaration](../../../packages/foundation/modeling/schema/src/LocalDate/LocalDate.calendarDay.ts#L95)
checks Gregorian dates.

After three unresolved rounds the orchestrator accepted a description of the
actual date constraints, retaining the required `DateValue.Encoded` link.
The resolver still needs a fix and a regression case proving that the local
import wins over a same-named export elsewhere in the workspace.
