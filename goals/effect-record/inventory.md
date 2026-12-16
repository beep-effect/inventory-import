---
type: Research
title: Record migration and pattern inventories
description: How to connect each census decision to a change, its verification and the pattern used to design enforcement.
---

# Record migration and pattern inventories

Use the [original TSV](../../explorations/effect-record/research/opportunities.tsv)
as the immutable baseline. Its [reading guide](../../explorations/effect-record/research/03-census.md)
defines the columns. Add rows during implementation.
For parallel batches, use the same columns in separate dated history files and
link them here. Use repository-relative paths and record commands verbatim.

See the [review decisions](history/2026-12-15-review.md) for the initial queue,
example dispositions and independent alternatives.

## Migration outcomes

| Lead ID | Related IDs | Current path and binding | Owner | Outcome and reason | Pattern IDs | Proof and result | Commit and PR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| REC-3554 | None | Comments.check.ts, firstLedger | CLI | Migrated the file count without changing place totals | COUNT-01 | [Before and after](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3315 | None | CiPlan.rules.ts, partitionTaskKindMap | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3317 | None | CiPlan.rules.ts, extraRequiredTask | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3319 | None | CiPlan.rules.ts, jobOfRequired | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3382 | None | Decisions.check.ts, decisions | CLI | Count own string keys directly | COUNT-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3466 | None | Origins.rules.ts, carriedGoals | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3467 | None | Origins.rules.ts, oldOrigins | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3646 | None | fixReads.ts, declaringFields | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3647 | None | fixReads.ts, patternFields | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3648 | None | fixReads.ts, fieldNodes.table | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3748 | None | typedRule.ts, loosenedProfile | CLI | Count own string keys directly | COUNT-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3770 | None | Provenance.rules.ts, entities | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3771 | None | Provenance.rules.ts, escapedWith.table | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3772 | None | Provenance.rules.ts, entrypoints | CLI | Preserve the readonly mapped keys and values | TYPE-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |
| REC-3777 | None | Strict.check.ts, withoutLedger | CLI | Count own string keys directly | COUNT-01 | [CLI proof](history/2026-12-15-launch.md) | 70974c7033, [#1968](https://github.com/beep-effect/inventory-import/pull/1968) |

The [readonly outcomes](readonly.tsv) extend this table. The [batch proof](history/2026-12-15-readonly.md)
records the consumer counterexample and verification commands.

The [construction ledger](construction.tsv) and [proof](history/2026-12-15-construction.md)
cover single entries, empty dictionaries and updates.

Keep the baseline ID across moves. Assign new IDs outside the original range
after checking for an existing lead. Track reviews through resolution. Record a
migration, evidence of prior resolution, or a justified exclusion for each lead.
If a shared change closes multiple leads, retain a row for each. A changed
assumption requires evidence, including the deciding counterexample. Record the
disposition of every related proposal. Review examples separately and preserve
controls for fixture selection.

## Patterns observed during migration

| Pattern ID | Site IDs | Before and after | Binding and type preconditions | Observable invariant | Positive fixture | Near miss | Proof command and result | Owner and commit | Proposed enforcement |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| COUNT-01 | REC-3554 | A.length(R.keys(ledger)) → R.size(ledger) | Effect Array and Record on a string-keyed ledger | Own enumerable string key count, no value reads | Two files with three findings | Stored paths still require their keys | [Comments tests and type check](history/2026-12-15-launch.md) | CLI 70974c7033 | Typed law candidate |
| COUNT-01 | REC-3382, 3748, 3777 | Length of R.keys → R.size | Resolved Record keys and built-in length or Effect Array length | Same count without reading values | Strict severity count | Membership check still needs every rule | [CLI proof](history/2026-12-15-launch.md) | CLI 70974c7033 | Typed law candidate |
| TYPE-01 | REC-3315, 3317, 3319, 3466, 3467, 3646–3648, 3770–3772 | Readonly mapped dictionary → R.ReadonlyRecord | Concrete string or finite literal keys, homogeneous value | Required keys and shallow readonly access | CI job lookup | REC-0221 generic input | [CLI proof](history/2026-12-15-launch.md) | CLI 70974c7033 | Check resolved types before blocking |
| TYPE-01 | [Readonly batch](readonly.tsv) | Readonly of Record → R.ReadonlyRecord | Built-in mapped types over string or finite literal keys | Identical JavaScript and preserved caller assignability | Locale catalog translations | REC-2442, finite English keys | [Consumer checks](history/2026-12-15-readonly.md) | Per row, effect-record/readonly | Advise where an invariant key could reject an existing caller |
| ONE-01 | [Construction](construction.tsv) | One property → R.singleton | One data property, known dictionary, sound key type | Same property descriptor and value | Auth schema member | REC-0158 requires two keys | [Proof](history/2026-12-15-construction.md) | Per row, construction | Advise on dictionary intent |
| ONE-02 | [Construction](construction.tsv) | Single pair → R.singleton | Effect Record, dense pair, compatible key domain | Computed reserved keys survive | REC-1804 | REC-2055 needs a broad key | [Proof](history/2026-12-15-construction.md) | Per row, construction | Check resulting key type first |
| EMPTY-01 | [Construction](construction.tsv) | Empty dictionary → R.empty | Contextual dictionary type, ordinary prototype | Same allocation point | REC-2395 | REC-0070 is a command specification | [Proof](history/2026-12-15-construction.md) | Per row, construction | Check owner and context |
| SET-01 | [Construction](construction.tsv) | Spread and override → R.set | Stable reads and plain copy | Same winning value and fresh identity | REC-0692 | REC-0401 mutates a row | [Proof](history/2026-12-15-construction.md) | Per row, construction | Advise on read order |
| SET-02 | REC-0508, REC-0509 | Optional spread → R.singleton when absent and R.set when present | Absent edit map is empty | Preserve missing-input behavior | Decision property tests | Required prior state | [Proof](history/2026-12-15-construction.md) | Catalog contract, construction | Advise on fallback semantics |

Use the same family ID for repeated operations with the same semantics. Add a
row per batch so later proofs cannot replace earlier ones. Split patterns when
the same surface syntax has different preconditions. Link fixtures to executable
tests. Record existing diagnostic, new typed law or advisory guidance with the
reason. Preserve the actual merged revision when it becomes available.

## Inventory checks

Run these baseline checks from the repository root. The first command should
report 2,602 accept, 827 review, 168 related, 899 reject and 68 example rows.
The second prints the original 3,429 lead IDs in sorted order.

```sh
cut -f3 explorations/effect-record/research/opportunities.tsv | tail -n +2 | sort | uniq -c
awk -F '\t' '$3 == "accept" || $3 == "review" { print $1 }' explorations/effect-record/research/opportunities.tsv | sort
```

At each audit compare the sorted IDs to the migration outcomes in both directions
with `comm -3`. Explain new IDs against the refreshed search. Use `sort | uniq -d`
to detect duplicate outcomes. Check that all 168 related rows point to accounted
leads, all 68 example observations have a review disposition, and the 899 controls
remain distinguishable from work. Join migration and pattern IDs in both directions.
Publish counts and any mismatches in goal history. Closure requires zero unexplained
differences, unowned leads, missing proofs, unresolved reviews or confirmed sites left.
