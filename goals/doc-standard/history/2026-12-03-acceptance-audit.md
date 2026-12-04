---
type: History
title: Documentation standard acceptance audit
description: Merge receipts for steps 1 through 9 and 8b, the checks behind the acceptance boxes, and the remaining work before step 10 closes.
---

# Documentation standard acceptance audit

The merge commits below are ancestors of both `origin/main` and the step 10 worktree's audit base `49e80ca1d`.
GitHub reports each PR as merged. The receipts are for the [plan](../PLAN.md). The goal's
[acceptance checklist](../SPEC.md) stays active while step 10 is verified.

| Step | Merged PR | Evidence |
| --- | --- | --- |
| 1 | [#831](https://github.com/beep-effect/inventory-import/pull/831), `3e87d0991` | Syntax-tree census found 1,041 records and zero untagged exports, out-of-list values or multi-name blocks. The [step 1 history](2026-12-03-step-1-categories.md) links the rewritten category decisions. |
| 2 | [#867](https://github.com/beep-effect/inventory-import/pull/867), `f514d4dcd` | DOC-1 through DOC-20, the standards index, the revised building and engineering guidance, and the worked examples in the skill. Backend, frontend and domain each name the skill. The PR records a passing `docs check`. |
| 3 | [#833](https://github.com/beep-effect/inventory-import/pull/833), `d81b3f4b3` | The ts-morph probe read 1,539 source files in 34 TypeScript packages with zero load failures. The first `DocModel` schema shipped with 15 refusal cases. |
| 4 | [#866](https://github.com/beep-effect/inventory-import/pull/866), `96d15a5f7` | The `DocExtractor` service and public `docs model` command shipped. The recorded workspace run read 35 packages and 1,526 modules. |
| 5 | [#901](https://github.com/beep-effect/inventory-import/pull/901), `ae1dec871` | The workspace model decoded with 1,600 modules, 12,015 export records, 878 overload records and 2,848 folded twins. The extractor decodes against `DocModel` before the command writes JSON. |
| 6 | [#958](https://github.com/beep-effect/inventory-import/pull/958), `bc9bf7590` | The five block laws shipped with a comparison of every opening ledger key and count across 41 packages. [#996](https://github.com/beep-effect/inventory-import/pull/996) added the taxonomy tasks and verified the uncached documentation shard across 42 packages. |
| 7 | [#1008](https://github.com/beep-effect/inventory-import/pull/1008), `45fd56d38` | Category and annotation-lead laws shipped with their initial ledgers and both fixers. The PR records byte-preservation and second-pass tests and a passing local `check:changed`. |
| 8 | [#835](https://github.com/beep-effect/inventory-import/pull/835), `bca4507e7` | Provenance, paths, decision pointers with `governs`, and hazards shipped with tests and ledgers. The empty decision-pointer and hazard ledgers are tracked at the root. |
| 8b | [#917](https://github.com/beep-effect/inventory-import/pull/917), `4b4b15314` | The merge diff has ten 100% renames. The PR records all links resolving, and fixtures cover unchanged renames, edits, removals, ambiguous matches and stale links. |
| 9 | [#928](https://github.com/beep-effect/inventory-import/pull/928), `726acb668` | Turbo makes package check, test and build depend on example generation. The PR records changing the expected value in `XlsxAddress.schema.ts` to `BAD-EXAMPLE`: `bun run test --filter=@beep/xlsx` failed with `expected 'A' to strictly equal 'BAD-EXAMPLE'` (1 failed, 210 passed). The source was restored. |

Step 9 covers fences opened with plain `ts`. [#815](https://github.com/beep-effect/inventory-import/pull/815) records
the decision to type-check service-dependent `ts check` fences only. [The broken-fence decision](../../../explorations/documentation/decisions/2026-12-03-a-broken-example-has-its-own-count.md)
records the separate allowance for `ts broken` fences and the ledger that tracks them.

The model has records for overloads of exported duals. The [member dual decision](../../../explorations/documentation/decisions/2026-12-03-the-overload-block-law-reads-member-duals.md)
gives the overload law responsibility for reading class static and interface member signatures from the syntax tree.
Their site-facing overload records are deferred.

## Worktree checks

- `bun run beep docs model --force` wrote the schema-validated workspace model for 42 packages, with 1,878 modules,
  13,740 export records and 38 links. All 38 links resolved.
- The focused CLI run passed all 214 tests in 12 files. `DocModel.test.ts`, `DocExtract.test.ts` and
  `DocFacets.test.ts` cover the schema round trip, extraction, module records, overloads, folded twins, kind and form.
  `DocLaws.test.ts`, `DocMaintenance.test.ts` and `Comments.test.ts` exercise passing and failing cases for the laws
  in steps 6–8. The commands and ledgers are listed in [docs/laws.md](../../../docs/laws.md).
- The loop-tier check dry run selected the seven documentation law tasks in each of 42 packages, the shared
  ledger comparison, and the four root comment laws. `Examples.test.ts` and `UnrunExamples.test.ts` passed in the
  focused run, alongside the lead, category and refused-tag fixer fixtures.
- All nine tracked catalog-domain documentation ledger shards contain `{}`. Root documentation ledger shards carry
  no catalog-domain entries. The step 10 gate still needs to compare live findings and run the generated catalog
  examples on the final integrated tree. An earlier integrated run reached 495 of 497 successful tasks, with failures
  in catalog-domain type-checking of generated examples and a nested-tag fixer test. The focused CLI run above includes
  that fixer test on the later worktree.

## Generated documentation

The integrated CLI regenerated the command reference and module map. The documentation standard, standards index
and engineering guide now name the checks that run and identify what needs review. The documentation check
passed across 1,557 documents after regeneration.
