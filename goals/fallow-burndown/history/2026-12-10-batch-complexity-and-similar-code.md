---
type: History
title: The complexity batch and the full similar-code scan
description: The step 6 round of 2026-12-10, every remaining function brought under 7 cyclomatic and 10 cognitive or recorded as an exception with its evidence, landed as one batch, then measured on main; and the first full similar-code scan in slices, with a verdict for each candidate and what fallow cannot lift.
---

# The complexity batch and the full similar-code scan

This round took the 204 functions left over the limits on `39ca0fe91`
([previous round](2026-12-09-named-functions-and-screens.md#measured-on-merged-main)) in lanes by package. Each lane
opened its own pull request. On Benjamin's ruling that the open pull requests
[land as one batch](../../../explorations/ideal-architecture/decisions/2026-12-10-the-open-pull-requests-land-as-one-batch.md),
they were merged into `batch/2026-12-10` and landed together as #1594, merged as `243c19a9dc`, after CI run
[48487749297](https://github.com/beep-effect/inventory-import/actions/runs/48487749297) passed on its head
`6a5aecbfeb` (28 checks passed, 6 skipped, 1 neutral).

| Pull request | Merged as | What was split |
| --- | --- | --- |
| #1568 | `09a338d4b7` | the CLI's config and publication decisions |
| #1575 | `23cef028d0` | six functions of app-map |
| #1580 | `8cce89b10a` | five functions of the scratchpad |
| #1560, #1563, #1571 | `243c19a9dc` (#1594) | the CLI's parsing, classification, setup, advisory and fixture decisions |
| #1562, #1564, #1570 | `243c19a9dc` (#1594) | the Docs, Release, Decisions and Mutants commands |
| #1565, #1578 | `243c19a9dc` (#1594) | the CSV and XLSX readers, utils, locale and the data table's functions |
| #1567, #1572, #1582 | `243c19a9dc` (#1594) | the catalog domain's decides, review, suggestion and import rules |
| #1573, #1588 | `243c19a9dc` (#1594) | the app's CLI, API, server tests and screen components |
| #1574 | `243c19a9dc` (#1594) | the list table, search box and data table hook |
| #1576 | `243c19a9dc` (#1594) | the ontology's construct findings and lift refusals |
| #1579 | `243c19a9dc` (#1594) | agent-record's ingest, erase, notice, rebuild and transfer |
| #1583 | `243c19a9dc` (#1594) | the review grid, queue, cell value, overlay and region table |
| #1584 | `243c19a9dc` (#1594) | the patches' `AskWhole` and the taxonomy's class graph view |
| #1589 | `243c19a9dc` (#1594) | the access functions |
| #1591, #1592 | `243c19a9dc` (#1594) | the catalog screens and the review model fold's tests |
| #1558 | `243c19a9dc` (#1594) | a `complexity-only` dispatch of the nightly fallow workflow, reporting every function over the limits |
| #1569 | `243c19a9dc` (#1594) | the nightly full similar-code scan, in slices of source files |

#1585 and #1587 were closed: the batch carries their splits.

## What the batch changed on the way

- #1582 had split the four transition rules below, and rewrote their lock entries. The helpers read a state's
  standing before narrowing it (TS2339) and added two clone groups. The batch restored the four rules and their lock
  entries to main's text.
- The review grid's split first gathered its scope reads into a `useGridScopes` helper. The ref-callbacks law does not
  treat that helper as a hook, so `grid.measureLine` passed to a `ref` counted as a callback made on each draw. Both
  lines components read `GridScope` themselves again, as before.
- The sidebar's provider and inset were given static class strings (`require-static-classes`).
- The verdicts file had three review keys twice (one already on main); fallow refuses such a file. Each key kept one
  verdict, the batch recorded the candidates its own changes made, and one real duplicate was consolidated: the
  QuickBooks driver's `concatBytes` and the Alchemy tar `joined` now call `Bytes.concat`.

## Seen on screen

Lane D drove the batch head `6a5aecbfe` and main `627d071ab` with one Playwright script, each on a fresh database
with AI turned off. It pressed "Use items_messy.csv", which read 200 rows: Needs a decision 24, Cannot import 21,
Ready 155. It then went through each tab and opened row 148.

- Desktop at 1440 × 900: the rows drawn and every row height were the same on both, in all four views, with no
  zero-height or overlapping row. Row 148 (Zinc-Plated Gloves L) is 67 px open or closed. Its 92 px detail band
  starts at the row's bottom edge and reads "Category supplies · Unit of measure BX · Unit cost $53.34 · Quantity on
  hand 919 BX".
- Phone at 390 × 844: no sideways scroll. The card list scrolls to its end and back. "Skip to the next decision" goes
  from Decision 1 of 20 (Cost) to Decision 20 (SKU clash, row 171 Oak Shop Towels), then is disabled.
- Console: the batch logs 4 "[ui-sdk] select: The trigger has no accessible name" warnings while the file loads, and
  main logs none. They come with the batch, most likely from its ui-sdk migration, not from a split; they were
  handed to the orchestrator for that lane. Every other step logs nothing on either.

Two things behave the same on main, so the batch did not cause them; both were handed to the orchestrator to route.
An Undo in the toast pressed within about a second of an accept is ignored, while the toolbar's Undo works. On the
phone, the Cannot import tab opens at "20 of 21" after a walk to decision 20.

## Measured on merged main

Fallow 3.55.0, in the nightly workflow dispatched on `243c19a9dc`
([run 48491203253](https://github.com/beep-effect/inventory-import/actions/runs/48491203253), job "Fallow complexity
report", artifact `fallow-complexity`). It analysed 86,569 functions in 4,705 files at 7 cyclomatic, 10 cognitive and
30 CRAP. It lists 23 functions: 4 over a complexity limit and 19 over the CRAP limit only (step 7's). Two more stay
under active threshold overrides.

### The exceptions

Each is recorded in `.fallowrc.jsonc` under `health.thresholdOverrides`, with its measured value as the ceiling, so
any growth fails the audit again. The SPEC's [cleanup scope](../../../explorations/fallow/decisions/2026-12-04-fallow-confirmed-issues.md)
requires case-specific evidence for each.

| Function | File | Cyclomatic / cognitive | Why it stays |
| --- | --- | --- | --- |
| `deepMerge` | `packages/foundation/modeling/utils/src/Struct.ts` | 8 / 10 | Vendored byte-identical from beep-effect, held to its hash by `laws vendor` ([vendored ruling](../../../explorations/fallow/decisions/2026-12-05-fallow-zero-clones-exceptions-as-ignores.md)); it is split upstream and comes back with `beep vendor sync` |
| `lineBreakWidth` | `packages/foundation/modeling/utils/src/Text.ts` | 8 / 8 | The same |
| `ATakeBackIsOfEverythingInForce` | `packages/catalog/domain/src/Import/Import.transition.ts` | 9 / 2 | A transition rule. Verify's lock keeps a rule's own text, not a helper's ([docs/verify.md](../../../docs/verify.md#the-lock-file)), so a transition states its whole claim where it is declared; #1582's split broke narrowing and added clones |
| `AReplaceIsOnlyOfAStoredItemOnTheVersionItNames` | `packages/catalog/domain/src/Item/Item.transition.ts` | 8 / 6 | The same |
| `ARestoreIsOnlyOfAnUnchangedItemAndExact` | `packages/catalog/domain/src/Item/Item.transition.ts` | 8 / 6 | The same |
| `NobodyUndoesAnotherPersonsGroup` | `packages/catalog/domain/src/Review/UndoingGroup.transition.ts` | 8 / 4 | The same |

No other function in the workspace is over 7 cyclomatic or 10 cognitive. The 19 CRAP-only functions are step 7's.

## The full similar-code scan

Benjamin chose to [run the full scan in slices and name what fallow cannot lift](../../../explorations/fallow/decisions/2026-12-10-the-full-similar-code-scan-runs-in-slices-and-names-what-fallow-cannot-lift.md).
#1569 made the nightly workflow do that: `beep ci similar-code-full` cuts the source files into slices of 48 and
halves any slice that reaches fallow's 1,000,000 comparisons. `beep ci similar-code` then reviews every slice's
candidates against `.fallow-similar-code-verdicts.json`.

### On main

On `243c19a9dc` ([run 48491203253](https://github.com/beep-effect/inventory-import/actions/runs/48491203253)), the
scan read 4,809 source files in 101 slices, which halving made 130 discoveries. It found 374 review keys with no
verdict: the earlier nightly scans listed only fallow's top 100 candidates and compared about one function in five.
Five lanes, split by the left function's path, read each pair and recorded a verdict for each:

| Lane | Paths | Review keys | Related but distinct | Unrelated | Intentional duplication | Same responsibility, consolidated |
| --- | --- | --- | --- | --- | --- | --- |
| v1 | the CLI's laws | 82 | 69 | 11 | 0 | 2 |
| v2 | the rest of the CLI's source | 89 | 84 | 4 | 0 | 1 |
| v3 | the CLI's tests and the other tools | 48 | 28 | 2 | 3 | 15 |
| v4 | foundation, drivers and the scratchpad | 74 | 60 | 3 | 11 | 0 |
| v5 | the apps, access, catalog, review and ontology | 81 | 70 | 4 | 2 | 5 |
| | | 374 | 311 | 24 | 16 | 23 |

The consolidations:

- `calledAs`: one export in `Laws/internal/tryCode.ts`, in place of the private copies in `loopLawsCode.ts` and
  `atomNamesCode.ts`. `fixReads.ts`'s `edgesOf` now reads a node's children through `keyedChildren`.
- `counted`: one copy in the CLI's `internal/reportFormatting.ts`, in place of those in `Changes.rules.ts` and
  `Conflicts.rules.ts`.
- `refusedAt` in the CLI's `test/support/fixes.ts`: the six fix tests' `refused` and `refusedIn` helpers (15 pairs)
  call it.
- Test helpers copied between two test files of one package moved to that package's test support: `draw` (review),
  `readJson` and Ana's `membership` and `refusal` (access host), `noTools` (the app's CLI).

The intentional duplications name their reason: vendored or shadcn parts, a test fixture kept to its own test, or two
packages whose tests share no support module. One of them, the `stage` helper of the app's server tests and of
catalog-web's tests, could be one copy only if catalog-web exported a test file, which takes an exception to the
pattern-keys law that is Benjamin's to give.

### On the branch with every verdict

On `daaa034b84` ([run 48502925253](https://github.com/beep-effect/inventory-import/actions/runs/48502925253)), the
scan read 4,811 source files, 129 discoveries, 2,229 candidates under 2,213 review keys. Every review key has a
verdict. What fallow cannot lift, with its counts:

| What | Count | Why |
| --- | --- | --- |
| Candidates whose review key another candidate carries | 21 | The same two function texts in another place, under a review key that already has its verdict (the `SpdxExpression` nodes' `toString`, the data grid's `getHasKeys`, the shadcn `useRoot`s, `getIsEditableTarget`, two test `column`s). fallow matches a verdict by its review key only when one candidate carries that key, and refuses a second verdict with the same key, so each of these stays listed as having none |
| Functions truncated at the model's 1,024 tokens | 129 | Embedded from their first 1,024 tokens only |
| Function forms outside fallow's extraction | 77,471 | Forms fallow does not extract (`unsupported-function`) |
| Functions under the minimum of 3 lines | 3,636 | Below fallow's `min_lines` |
| Neighbours past the 20-neighbour cap | 6 | One slice; every other slice's comparison phase completed |

So the scan leaves no candidate open but those 21, each of which repeats a reviewed pair.
