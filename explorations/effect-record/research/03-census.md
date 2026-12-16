---
type: Research
title: Record migration census
description: Reconciled candidates, review work and controls across the pinned repository, with source anchors and proposed tests.
---

# Record migration census

The [site inventory](opportunities.tsv) has **2,602 accepted candidates in 867 files**
and **827 review items in 376 files**. Together they touch 1,069 files. The 48
specialists searched the [same 6,225 paths](02-method.md) for the
[installed API](01-exports.md). Their [search notes](04-searches.md) preserve
queries, negative results and probe limits. An acceptance here is a source-level
recommendation. The proposed substitutions still need compilation and site tests.

## How to use the inventory

Read as UTF-8 text split at tabs, with a header and one physical line per observation.
Treat quotes, backticks and leading operators as source text. Filter on `decision`.
Keep the IDs stable in the goal, even when new work moves a source line.

- **accept** schedules one candidate. Use the file, baseline line, binding and expression
  to find it. The proof column proposes what to run or add. Read the linked evidence
  before changing it. Assign one writer per file.
- **review** requires the stated parity question to be resolved first. Promote with
  evidence or record a justified exclusion. Any accepted alternative still migrates.
- **related** links 168 more observations to 104 shared decisions. Retrieve every row
  whose lead equals the chosen ID. A related operation may compose with the lead or
  describe an alternative. Account for each when closing the lead.
- **reject** preserves 899 representative controls, including existing uses. These
  can seed negative tests. **example** preserves 68 specialist observations for
  separate review, including duplicate readings of the same example.

The raw 4,564 observations comprise 2,788 accepts, 809 reviews, 899 controls and
68 examples. The specialist column preserves those judgments. The decision column
applies reconciliation. Four negative controls for R.some had an empty replacement,
rendered as “Keep existing code”. The 3,429 leads are work estimates. A site can
include distinct type and value edits, multiple expressions on one line or a shared
helper whose removal settles several rows. Repeat the search after migration.

## Reconciliation

Compare the full expression and result shape. Group competing proposals at the
same operation, including the surrounding builder and its nested callbacks on
adjacent lines. Keep distinct nested singleton literals, separate type occurrences,
and independent operations on the same line. Order the lead choices as follows.

- Prefer a transformation naming what changes. At REC-0307, four proposals describe
  [one basename projection](../../../apps/inventory/test/web/Shell/samples.test.ts).
  R.mapKeys preserves the values. Use R.map for values alone, R.mapEntries for both,
  R.collect for an array result and R.fromIterableBy when retaining each input.
- Use a predicate for emptiness and R.size for a count. For duplicate predicate
  suggestions use the readonly view unless callers require mutable narrowing.
  Preserve assertion diagnostics. REC-3554 is a direct count.
- Choose a known-key modification for initialized counters and a set for an
  unconditional write. Keep assignment to an existing target distinct from copying.
  Prefer the reducer for a whole fold and R.union for a binary merge. Keep the
  IntersectKeys type in REC-1597 separate from runtime intersection semantics.
- Route competing safety judgments to review. In particular, check property-read
  timing, sparse iteration, inherited properties, duplicate keys, symbol behavior
  and generic inference. Check the whole pipeline before applying a narrower rewrite.
  Under [Effect-first rule 20](../../../.agents/skills/effect-first-development/SKILL.md),
  optional fixed fields require evidence of a dynamic dictionary before R.getSomes.
  Inspect known structs for O.getSomesStruct instead.
- Test all 343 readonly type reviews. Of those, 337 are handwritten index
  signatures whose keyof can narrow from string or number to string. Reject numeric
  keys and PropertyKey where the installed constraint cannot express them.
  Check fresh-object inference, contextual typing and tuple widening for literals.
  R.singleton needs a dictionary use, even when a one-property struct compiles.

## Coverage limits

Each export received its own search. Searches combine syntax walks, text patterns,
selected type probes and source review. These methods can miss indirect aliases,
generated operations and inferred dictionaries, particularly fixed property names.
A zero means the search found no eligible lead. No exhaustive semantic proof or
full candidate test run is claimed. No lead targets the generated namespace pin
file. Check provenance again at implementation time.

Outside the TypeScript census, [the review table example](../../../docs/review-table.md)
at lines 123–125 is a separate documentation lead for R.ReadonlyRecord and R.get.
Preserve its missing-unit fallback. Historical research excerpts and quoted checker
fixtures stay as evidence. Review executable snippets in their own import context.

## Counts after reconciliation

| Export | Accept | Review | Related | Control | Example |
| --- | ---: | ---: | ---: | ---: | ---: |
| `R.ReadonlyRecord` | 1212 | 343 | 0 | 34 | 0 |
| `R.ReadonlyRecord.IsFiniteString` | 0 | 0 | 0 | 9 | 0 |
| `R.ReadonlyRecord.NonLiteralKey` | 0 | 0 | 1 | 9 | 0 |
| `R.ReadonlyRecord.IntersectKeys` | 1 | 0 | 0 | 11 | 0 |
| `R.ReadonlyRecord.GroupByResult` | 10 | 1 | 0 | 9 | 2 |
| `R.ReadonlyRecordTypeLambda` | 0 | 0 | 0 | 5 | 0 |
| `R.empty` | 158 | 18 | 7 | 42 | 0 |
| `R.isEmptyRecord` | 0 | 0 | 15 | 17 | 11 |
| `R.isEmptyReadonlyRecord` | 40 | 10 | 0 | 26 | 12 |
| `R.fromIterableWith` | 96 | 29 | 39 | 35 | 0 |
| `R.fromIterableBy` | 13 | 8 | 0 | 22 | 0 |
| `R.fromEntries` | 3 | 1 | 3 | 9 | 0 |
| `R.collect` | 88 | 9 | 21 | 40 | 0 |
| `R.toEntries` | 6 | 6 | 7 | 10 | 0 |
| `R.size` | 17 | 2 | 11 | 23 | 10 |
| `R.has` | 5 | 8 | 0 | 25 | 0 |
| `R.get` | 12 | 12 | 1 | 24 | 0 |
| `R.modify` | 13 | 0 | 0 | 19 | 0 |
| `R.replace` | 0 | 0 | 2 | 16 | 0 |
| `R.remove` | 18 | 4 | 1 | 36 | 0 |
| `R.pop` | 2 | 1 | 0 | 29 | 0 |
| `R.map` | 17 | 3 | 1 | 25 | 0 |
| `R.mapKeys` | 6 | 0 | 1 | 11 | 0 |
| `R.mapEntries` | 4 | 4 | 10 | 16 | 0 |
| `R.filterMap` | 2 | 3 | 1 | 14 | 0 |
| `R.filter` | 4 | 3 | 1 | 18 | 2 |
| `R.getSomes` | 11 | 57 | 6 | 23 | 1 |
| `R.getFailures` | 0 | 0 | 0 | 10 | 1 |
| `R.getSuccesses` | 0 | 1 | 0 | 9 | 0 |
| `R.partition` | 2 | 0 | 0 | 9 | 0 |
| `R.separate` | 0 | 0 | 0 | 13 | 0 |
| `R.keys` | 3 | 3 | 7 | 41 | 2 |
| `R.values` | 4 | 1 | 1 | 14 | 0 |
| `R.set` | 109 | 58 | 10 | 40 | 0 |
| `R.assignProperty` | 20 | 23 | 10 | 16 | 0 |
| `R.isSubrecordBy` | 1 | 2 | 0 | 12 | 0 |
| `R.isSubrecord` | 1 | 0 | 2 | 11 | 0 |
| `R.reduce` | 13 | 11 | 4 | 16 | 0 |
| `R.every` | 12 | 3 | 2 | 13 | 0 |
| `R.some` | 22 | 4 | 0 | 4 | 0 |
| `R.union` | 13 | 12 | 3 | 16 | 2 |
| `R.intersection` | 4 | 1 | 1 | 14 | 0 |
| `R.difference` | 0 | 0 | 0 | 13 | 0 |
| `R.makeEquivalence` | 2 | 4 | 0 | 18 | 2 |
| `R.singleton` | 645 | 176 | 0 | 28 | 22 |
| `R.makeReducerUnion` | 3 | 0 | 0 | 14 | 1 |
| `R.makeReducerIntersection` | 0 | 0 | 0 | 13 | 0 |
| `R.findFirst` | 10 | 6 | 0 | 18 | 0 |
