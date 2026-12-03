---
type: History
title: Mutants of the catalog's contract
description: Step 8's lane for @inventory/catalog-contract. 40 mutants of the contract's checks, decodes, SKU key and limits, each held by a story; the nine no test saw are killed by a new test of an item's bounds.
from: goals/reference-grade
---

# Mutants of the catalog's contract

Step 8 asks for `mutants:sample` in `bun run proofs` for every `*-contract` package, each survivor killed or named.
This lane does it for `@inventory/catalog-contract`, on the runner that takes a mutant with no proof
(`2026-12-03-step-8-story-only-mutants.md`, PR #770, not yet merged when this lane was built on it).

## What was done

- `packages/catalog/contract/mutants/mutants.json`: 40 mutants, none with a `proof`, each `expect: "story"`, run
  against all 20 of the package's test files (the whole suite takes about 2 s). By target: `ItemFields` 10, `UnitCost`
  4, `skuKey` 4, `Count` 3, `IsoDate` 3, `StagedTable` 3, `UploadHead` 3, `UploadStart` 2, `ItemEdit` 2,
  `ImportResult` 2, `Dimensions` 1, `UploadChunk` 1, `DecisionDelta` 1, `TakeBackState` 1. By kind: 28 `check`, 12
  `field`. The sample is six: `skukey-hyphen-dropped`, `cost-units-cents`, `count-fraction`, `columns-201`,
  `pieces-too-few`, `result-left-out-uncounted`.
- `packages/catalog/contract/test/ItemFieldsBounds.test.ts`, new: an item's values at each bound are accepted, and one
  past each is refused at the field it names.
- `package.json`: the `mutants` and `mutants:sample` scripts. `turbo.json`, new: the two tasks, reading the package's
  `src`, `test`, `mutants` and config, after `//#patches:installed` and the `transit` of the CLI, the kernel, the
  schema kit and the workbook kit. A turbo dry run lists the package's `mutants:sample` with those five dependencies.
- `packages/catalog/contract/mutants/README.md`: what is mutated, how the expectations were recorded, the survivors.

## Counts and times

The first run of all 40 (`--all --jobs 2 --keep`, load average 44 to 73) exited 1 in 35 s of wall time: 31 held by a
story, 9 by neither. With the new test, the nine run on their own were each `story`. The run of all 40 as recorded
exited 0 in 49 s (load average 60 to 78): 40 `story`, all `same`. `--sample` exited 0 in 9 s.

## The survivors, and how each was handled

All nine were killed; none was dropped. Each was a check of `ItemFields` or a value it is made of, which only the
server's second decode of a row before writing reaches, and no test sent a value past it:

| Mutant | What it let through | Killed by (`ItemFieldsBounds`) |
| --- | --- | --- |
| `sku-lowercase` | `shh-9574` | refuse a SKU in lower case, at sku |
| `name-only-spaces` | a name of three spaces | refuse a name of only spaces, at name |
| `vendors-four` | a fourth vendor | refuse a fourth vendor, at vendors |
| `cost-five-decimals` | `0.12345` | refuse a cost with five decimals, at unitCost |
| `cost-negative` | `-1` | refuse a cost below zero, at unitCost |
| `count-fraction` | a quantity of 21.5 | refuse a quantity of 21.5, at quantityOnHand |
| `count-negative` | a quantity of -1 | refuse a quantity below zero, at quantityOnHand |
| `count-unbounded` | a reorder point of 1,000,000,000,000 | refuse a reorder point past the largest stock number, at reorderPoint |
| `dimension-zero` | a length of 0 | refuse a length of zero, at dimensions.length |

`name-only-spaces` is worth a word: the edit's own test refuses a name of only spaces, but an edit trims first, so the
empty name is refused by `NonEmptyString` and the "not only spaces" check is never reached there.

## Not done, and seen

- `bun run beep laws model-inputs` passes, but it walks only packages whose layer is `domain`
  (`ModelInputs.check.ts`, `models`), so it holds nothing of this package's inputs. They were written by hand, and
  name the whole `src` and `test` folders so that nothing the stories import is left out.
- Once, a baseline failed on `Decision.property: is sent and read back as itself` (a round trip of `SaveRequest` on a
  seed drawn each run), and the runner stopped before any mutant. It was not seen in 145 runs of that test on its own
  afterwards, nor in any other baseline. Its counterexample was not kept.
- The table assistant's schemas, the Items page's query, suggestions and the HTTP refusals have no mutants: none is a
  rule of an import.
