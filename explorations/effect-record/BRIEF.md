---
type: Brief
title: Migrate dictionary operations to effect/Record
description: Approved scope for migration, pattern capture, deterministic enforcement and agent guidance after the specialist census.
---

# Migrate dictionary operations to effect/Record

## Problem

The [type-check configuration](../../tsconfig.base.json) already makes
`preferEffectRecord` an error. It catches native APIs such as Object.keys.
An existing Effect composition can still hide the operation. For example,
[the comments law](../../packages/tooling/tool/cli/src/commands/Laws/Comments.check.ts)
counts keys with A.length and R.keys. R.size names that operation directly.
A filter over entries may need an array of pairs, so changing it to R.filter
can change the result shape. The census must tell these cases apart.

## Appetite

The [census](research/03-census.md) identifies 2,602 accepted candidates and 827
review items across 1,069 files. Migrate every accepted lead in the [inventory](research/opportunities.tsv),
including type-only and single-site wins. Resolve all reviews and account for every related row.

One proposed goal, `effect-record`, measured in reviewed sites and verified pattern
families. Start with one bounded migration, then batch by file owner to prevent
overlapping edits. Budget a final enforcement and guidance phase after the last
migration. Benjamin confirmed this brief on 2026-12-15. Goal creation follows separately.

## Sketch

1. Recheck installed exports and source anchors at goal start. Reconcile new files,
   moved sites and changed dependencies. Give each accepted site one owner and one
   migration outcome. Resolve every review item before closing the census.
2. Prove behavior and inferred types at the first site. Migrate all accepted sites.
   As each change lands, append a row to a second inventory owned by the goal.
   Store pattern ID, site IDs, before and after, binding and type preconditions,
   a positive fixture, a near miss, the observable invariant, proof command and
   result, owner, commit and proposed enforcement. Group by operation and semantics.
3. After migration, replay the patterns against the repository. Use the existing
   diagnostic when it already rejects an example. Test a new type-aware Oxlint rule
   against the installed tooling. Verify actual access to resolved imports and
   types before relying on it. If unavailable, implement a typed repository check. Route ambiguous cases to the hook and trait.
4. Every new hard error must name the location, reason and replacement. Verify
   positive and negative fixtures, shadowing, aliased imports, pipes, renamed
   locals, unrelated objects, generated origins and exclusions. Prove the clean
   tree passes and a deliberately reintroduced violation fails locally and on CI.
5. Use residual judgment cases for a Record trait. Draft name, subject,
   requirement, applicability and purpose from real migrations. Check overlap and
   obtain explicit dialog approval before saving the file, decision and standards
   entry. Keep trait findings advisory. Test hook hints and update both skills
   with a migrated example and a counterexample.

## Rabbit holes

A predicate can stop early where materializing entries reads every getter.
An updater may skip a missing key while a spread adds it. Compare failure channels,
literal keys and callback positions. A dictionary of Options differs from a typed
struct. See [the Effect skill](../../.agents/skills/effect-first-development/SKILL.md)
and [schema ownership](../../docs/standards/schema-first.md). Check compiler
cost and coverage across project references and files outside the default build.

## No-gos

No changes to protected source, weakened schema boundaries, assertions to force a
rewrite, rules based on identifier spelling alone or baselines hiding open sites.
Keep historical evidence intact. No new runtime dependency for the theme bootstrap.

## Map

Proposed goal `effect-record` (NET-NEW). First slice candidate is a key count
in the comments law, its regression proof and the first pattern row. Later slices
start after the first proof, and enforcement follows migration and pattern review.

| Part | Where to work and what to prove |
| --- | --- |
| Migration and two inventories | NET-NEW goal plan and ledgers derived from this census. Each accepted site links to a test and a pattern. Repeat the search on the final tree. |
| Law | Compare [idiom rules](../../packages/tooling/tool/cli/src/commands/Laws/IdiomRules.check.ts) and [typed profiles](../../packages/tooling/tool/cli/src/commands/Laws/internal/typedRule.ts). NET-NEW Record diagnostics and fixtures. Update [idiom standard](../../docs/standards/idioms.md). |
| Quality and CI | Wire the check through [repo CLI](../../packages/tooling/tool/cli/package.json), [root check scripts](../../package.json), [partitions](../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts) and [CI](../../.github/workflows/ci.yml). Verify changed-file selection and full runs, including scratchpad. Capture the executed job and tested revision. |
| Steering | Extend [edit hook](../../packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts) following [filter hints](../../packages/tooling/tool/cli/src/commands/Hook/FilterIdioms.rules.ts). Test hints on ambiguous examples and silence on compliant code. |
| Agent practice | Update [Effect-first](../../.agents/skills/effect-first-development/SKILL.md) and [Crispen](../../.agents/skills/crispen/SKILL.md). Add the approved NET-NEW trait via [traits procedure](../../.agents/skills/traits/SKILL.md) and [standards](../../docs/standards/traits.md). |
