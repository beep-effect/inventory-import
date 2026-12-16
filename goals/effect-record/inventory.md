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

The [traversal ledger](traversals.tsv) records each remaining lead, related
proposal and example separately. The [proof](history/2026-12-15-traversals.md)
covers the checks and the additional review-table examples. A subsumed row
names the chosen operation. An exclusion states which contract it would break.

The [rescan ledger](rescan.tsv) and [integration proof](history/2026-12-15-rescan.md)
add REC-4568 through REC-4619. The three rows for REC-1533, REC-1839 and
REC-2366 supersede their original review decisions. Count each lead once.

The [merge rescan](history/2026-12-16-merge.md) adds REC-4620 through REC-4624
to the same ledger for the documentation review commands.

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
| TYPE-01 | [Traversal](traversals.tsv) | Mapped dictionary → R.ReadonlyRecord | Uncorrelated values and compatible callers | Preserve optionality and accepted inputs | REC-1386 | REC-3592 and REC-3594 lose assignability | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Check public consumers |
| TYPE-02 | [Traversal](traversals.tsv) | Derived dictionary key or bucket → ReadonlyRecord helper | Established grouping, finite intersection or inferred key domain | Preserve nonempty buckets and avoid false completeness | REC-4547, REC-1597, REC-2725 | Extract over a broad string retains a finite subset | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on key domains |
| EMPTY-01 | [Traversal](traversals.tsv) | Typed empty seed → R.empty | Private ordinary object | Preserve allocation and mutability | REC-1128 | Null-prototype cache | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on ownership |
| ONE-01 | [Traversal](traversals.tsv) | Computed fixture → R.singleton | One data property | Same key and field value | REC-3547 | An index union can claim absent keys | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Check inferred result |
| COUNT-01 | [Traversal](traversals.tsv) | Keys length → R.size | Resolved key count | Own enumerable strings, no value reads | REC-0261, REC-1555 | REC-2128 demonstrates names | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Typed law candidate |
| COUNT-02 | [Traversal](traversals.tsv) | Size comparison → R.isEmptyReadonlyRecord | Zero or positive own key count | Preserve polarity and type guards | REC-3530 | REC-2668 includes inherited keys | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Check resolved size and predicate type |
| VISIT-01 | [Traversal](traversals.tsv) | Entry or key projection → R.keys, values or toEntries | Stable reads with the same key set | Preserve eager reads and order | REC-2848, REC-3666 | REC-2747 reads between parser calls | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on snapshot timing |
| VISIT-02 | [Traversal](traversals.tsv) | Mapped entries or fold → R.collect or R.reduce | Stable data, callback independent of index | Key first for collect, accumulator and value first for reduce | REC-2838, REC-3566 | REC-3801 needs a snapshot | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on reads and callback arity |
| VISIT-03 | [Traversal](traversals.tsv) | Array predicate → R.some, every or findFirst | Inert unvisited values | Preserve short circuit and the selected pair | REC-3587, REC-3674 | REC-0319 may skip a getter | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on skipped reads |
| BUILD-01 | [Traversal](traversals.tsv) | Pair array → R.fromEntries, fromIterableWith or fromIterableBy | Dense iterable and safe destination writes | Keep key order, last winner and value identity | REC-1474, REC-3602, REC-4549 | REC-1679 can invoke an inherited setter | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on density, collisions and indexes |
| WRITE-01 | [Traversal](traversals.tsv) | Local write → R.assignProperty | Same target, safe key | Preserve mutation, descriptor and write timing | REC-2436 | REC-2722 observes the prototype setter | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on dynamic keys |
| SET-01 | [Traversal](traversals.tsv) | Increment seeded tally → R.set | Plain own number values | Preserve initialized keys and a fresh copy | REC-1444 | R.modify would require an unwrap | [Proof](history/2026-12-15-traversals.md) | NLP, traversals | Advise on presence |
| CHANGE-01 | [Traversal](traversals.tsv) | Copy with one change → R.modify, remove or pop | Known own entry or explicit missing case | Preserve absence, copy and returned value | REC-0988, REC-2904, REC-3301 | REC-1543 would miss an insertion | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on presence |
| LOOKUP-01 | [Traversal](traversals.tsv) | Check or read → R.has or R.get | Own-key lookup | Keep present undefined distinct from missing | REC-1742, REC-2065 | Inherited lookup or unbound method | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Check ownership and receiver |
| PROJECT-01 | [Traversal](traversals.tsv) | Rebuild entries → R.map, mapKeys, mapEntries or filter | Plain string keys and stable values | Keep the intended keys, collision order and value reads | REC-1505, REC-4358 | REC-2168 snapshots first | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on getters and symbols |
| PROJECT-02 | [Traversal](traversals.tsv) | Classify or compact → R.partition, filterMap or keyed extraction | Unique keys and homogeneous Option or Result payloads | Keep failure evidence and tag orientation | REC-3453, REC-3689, REC-4238 | Later None hides earlier Some on a repeated key | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on uniqueness and information loss |
| MERGE-01 | [Traversal](traversals.tsv) | Combine dictionaries → R.union, intersection or makeReducerUnion | Plain inputs and explicit overlap function | Preserve collision policy and string key order | REC-1479, REC-3564, REC-3552 | REC-1686 can trigger a setter | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on overlap and ownership |
| EQUAL-01 | [Traversal](traversals.tsv) | Keyed comparison → R.makeEquivalence or isSubrecord family | Same comparator and ownership, unique keys | Preserve equality direction and depth | REC-1631, REC-3719 | REC-3473 retains shared graph state | [Proof](history/2026-12-15-traversals.md) | Per row, traversals | Advise on equality semantics |
| TYPE-01 | [Rescan](rescan.tsv) | Dictionary types → R.ReadonlyRecord | Concrete key domains | Existing callers compile | Git command masks | Catalog TextBook.en accepts broader inputs | [Checks](history/2026-12-15-rescan.md) | Per row, rescan | Advise on invariance |
| ONE-01 | [Rescan](rescan.tsv) | Computed fixture → R.singleton | Known environment or header key | Same own value | ImportLists.slow.test.ts | A key union can overstate presence | [Checks](history/2026-12-15-rescan.md) | Per row, rescan | Advise on inferred keys |
| EMPTY-01 | [Rescan](rescan.tsv) | Empty relationships → R.empty | Ordinary fresh dictionary | Readonly return remains | DocText.service.test.ts | Null-prototype map | [Checks](history/2026-12-15-rescan.md) | Per row, rescan | Advise on prototype |
| SET-01 | [Rescan](rescan.tsv) | Copy with fixed override → R.set | Stable value | Prior map retained | Git.test.ts | REC-3014 reads getters | [Checks](history/2026-12-15-rescan.md) | Per row, rescan | Advise on evaluation order |
| BUILD-01 | [Rescan](rescan.tsv) | Indexed projection → R.fromIterableWith | Dense local array entries | Preserve ordinal | attributes.property.test.ts | Sparse input | [Checks](history/2026-12-15-rescan.md) | Per row, rescan | Advise on iterators |

Use the same family ID for repeated operations with the same semantics. Add a
row per batch so later proofs cannot replace earlier ones. Split patterns when
the same surface syntax has different preconditions. Link fixtures to executable
tests. Record existing diagnostic, new typed law or advisory guidance with the
reason. Preserve the actual merged revision when it becomes available.

The [enforcement proof](history/2026-12-15-enforcement.md) records the
typed law for COUNT-01 and why the other families remain advisory.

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
