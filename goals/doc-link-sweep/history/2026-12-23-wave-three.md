---
type: History
title: Wave three of the documentation link sweep
description: Paired readings for 1,088 repaired directions in workflow, app-map, catalog-domain and ontology.
---

# Wave three of the documentation link sweep

## Merged work

[Wave one](2026-12-22-wave-one.md) merged in [#2303](https://github.com/beep-effect/inventory-import/pull/2303)
at `23d774789c`. The [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/51011866280)
on `0c9f0bed7e` passed the build. GitHub reported 31 checks passed, five skipped and none failed.

[Wave two](2026-12-22-wave-two.md) merged in [#2310](https://github.com/beep-effect/inventory-import/pull/2310)
at `528a0ba632`. The [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/51460098662)
on `7c966021d2` passed the build. GitHub reported 31 checks passed, five skipped and none failed.
The replacement retained the tree of [#2309](https://github.com/beep-effect/inventory-import/pull/2309).

## Scope

On that merged base, `bun run beep docs link-inventory` counted 1,900 missing directions.
Catalog domain had two fewer than the [lane plan](2026-12-22-review-lanes.md) estimated.
The companion writer supplied 1,000 directions. The remaining 88 needed purposes drawn from the declarations.
The four commits from `44035dcc50` through `ebf8a92a5c` change only comments, including a new block
for the previously exempt `NotAsked.Encoded` in ontology test support.

| Owner | Files | Directions | First pass changes requested |
| --- | ---: | ---: | ---: |
| `packages/foundation/modeling/workflow` | 6 | 72 | 0 |
| `packages/tooling/tool/app-map` | 26 | 258 | 21 |
| `packages/catalog/domain` | 173 | 624 | 62 |
| `packages/ontology` | 13 | 134 | 13 |
| Total | 218 | 1,088 | 96 |

## Paired readings

Two independent readers saw each edited block with its declaration. Either reader could request a change.
The next pair read the revised text. A disagreement counts once per block when the two verdicts differ.

The readers caught descriptions that treated nested fields as top-level fields, empty sections and missing
routes to decoded values. The Java probe decoder now points to the full error stream it reads.
The restore command keeps its existing schema identifier. One reader suggested changing that identifier,
which would change runtime metadata. The revised comment explains the two restore replies instead.

| Source commit | Blocks | Calls | Combined reader minutes | Changes requested | Disagreements |
| --- | ---: | ---: | ---: | ---: | ---: |
| `ebf8a92a5c` | 1,088 | 92 | 49.69 | 96 | 18 |
| `f127bdb2a7` | 96 | 10 | 5.54 | 10 | 5 |
| `5cecbbfc8e` | 10 | 6 | 1.17 | 1 | 1 |
| `652c0d9a20` | 1 | 2 | 0.26 | 0 | 0 |

After three rounds the only disagreement left was on `RowOutcome`. The coordinator adjudicated it under DOC-9
and approved a fourth pair for this block alone. The lead now links `ReviewOutcome` inline, the purpose uses a
straight apostrophe and both navigation tags remain. Both readers accepted that revision.

Claude Fable 5.2 made 110 calls over 56.67 combined reader minutes, including revisions. Each of the 1,088
final blocks has two Keep verdicts, matched by export, file and block digest. The paired receipt for
`652c0d9a20` has SHA-256 `6c02b2795b42205efaeb7f2d549bfd548feaeab62f74e229d7f977195904b1f7`.
The review inputs, individual ballots and combined receipt stay outside the repository.

## Inventory

The workspace inventory covered 7,328 modules with 136 exclusions. It includes the adjudicated inline link
to `ReviewOutcome` and resolves all 1,154 inline and navigation links in the reviewed exports. All four
owners have zero missing directions. The same four companion alias diagnostics remain in the Bombadil
import screens experiment as on the base.

The remaining 812 directions on this branch split across the next two waves.

| Wave | Owner | Missing directions |
| --- | --- | ---: |
| 4 | `packages/catalog/host` | 48 |
| 4 | `apps/model` | 20 |
| 4 | `packages/infra` | 122 |
| 4 | `packages/drivers/nlp-mcp` | 92 |
| 4 | `packages/catalog/web` | 214 |
| 5 | `packages/drivers/github` | 216 |
| 5 | `apps/inventory` | 100 |

[PR #2311](https://github.com/beep-effect/inventory-import/pull/2311) advanced main to `4a4d2b638a`
during this work. Its changes to two test files and a Turbo configuration are outside the 218 files here.
Recount after integration. Hosted CI still needs to run the laws and checks for this wave. Step 3 remains open.
