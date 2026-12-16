---
type: Research
title: Record migration and pattern inventories
description: How to connect each census decision to a change, its verification and the pattern used to design enforcement.
---

# Record migration and pattern inventories

Use the [original TSV](../../explorations/effect-record/research/opportunities.tsv)
as the immutable baseline. Its [reading guide](../../explorations/effect-record/research/03-census.md)
defines the columns. The tables below start empty. Add rows during implementation.
For parallel batches, use the same columns in separate dated history files and
link them here. Use repository-relative paths and record commands verbatim.

## Migration outcomes

| Lead ID | Related IDs | Current path and binding | Owner | Outcome and reason | Pattern IDs | Proof and result | Commit and PR |
| --- | --- | --- | --- | --- | --- | --- | --- |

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
