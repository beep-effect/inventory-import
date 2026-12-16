---
type: Goal
title: Use effect/Record for dictionary operations
description: Migrate confirmed dictionary operations across owned TypeScript, capture patterns during migration and enforce proven cases in local checks and CI.
status: done
from: explorations/effect-record
---

# Use effect/Record for dictionary operations

## Objective

Carry out the [signed brief](../../explorations/effect-record/BRIEF.md). Use the
direct Effect operation wherever it preserves the intended behavior and type contract.
Migrate every confirmed opportunity, including isolated and type-only changes. Use
evidence from those edits to prevent recurrence through a typed law, CI and agent guidance.

The [census](../../explorations/effect-record/research/03-census.md) starts with
2,602 accepted candidates and 827 reviews across 1,069 files. The
[site inventory](../../explorations/effect-record/research/opportunities.tsv)
owns the original IDs and observations. The [plan](PLAN.md) describes how to
reconcile all 4,564 rows and track subsequent findings.

## Non-goals

- No quota per export. Keep justified exceptions and record their evidence.
- Leave protected, vendored and external sources, historical evidence and standalone
  JavaScript intact. Add no Effect dependency to the theme bootstrap.
- No assertion to force a type, weakened schema boundary, blanket literal rewrite,
  spelling-only detector or baseline that hides unresolved work.
- Keep judgment advisory. Do not duplicate an existing diagnostic in a new law or
  encode a deterministic refusal again as a trait.

## Constraints

- Cover owned TypeScript in apps, packages, tests, tooling, configs and scratchpad.
  Trace generated code to its authoring source and regenerate it. Review executable
  examples separately in their actual context. Recheck ownership at each rescan.
- Use [the installed API](../../explorations/effect-record/research/01-exports.md)
  and [canonical imports](../../docs/standards/effect-imports.md). Revalidate the
  installed version before relying on any reference checkout or previous probe.
- Preserve inferred key and value relationships, optionality, mutation and identity,
  key order and collisions, property ownership, getter timing, short-circuiting,
  callback arguments, failure channels and observable diagnostics. Test relevant
  counterexamples. Keep schema operations on their [owner](../../docs/standards/schema-first.md).
  Reserve R.getSomes for homogeneous dynamic dictionaries. Retain precise known
  struct fields with O.getSomesStruct where applicable.
- Capture patterns as changes land. Finish migration and review those patterns
  before implementing enforcement. Prefer type-aware Oxlint when it can resolve
  the required bindings and types. Otherwise implement a typed repository check.
  Follow [commands only](../../docs/standards/commands-only.md).
- Benjamin approves the exact trait in dialog before it is saved. Follow the
  [traits procedure](../../.agents/skills/traits/SKILL.md) and [standard](../../docs/standards/traits.md).
  An overlap check previously wrote a draft with approval unset. Verify a read-only
  path or compare the stored traits manually before approval.

## Acceptance

- [x] Run the [corpus procedure](../../explorations/effect-record/research/02-method.md)
  and repeat the [specialist searches](../../explorations/effect-record/research/04-searches.md)
  at launch and on the final tree. Record revisions, installed exports, file counts,
  drift, exclusions and new IDs. Reconcile every baseline ID and new finding using
  the [inventory checks](inventory.md). No orphan IDs, unresolved reviews or confirmed
  migrations outstanding. Document the separate example review.
- [x] Run the repo CLI's Comments tests and package check for REC-3554. Show equal
  file counts for empty and populated ledgers, unchanged place totals and preserved
  numeric typing. Link the change and proof to the first pattern.
- [x] For every migration batch, record the affected package check and focused test
  commands, results and commits. Run `bun run check:changed` and check changed
  TypeScript with `check_traits` as required. Verify each migration has a pattern,
  positive fixture, near miss and evidence for runtime behavior or type parity.
- [x] Run the new typed check and its fixture tests. Record the Oxlint capability
  probe, existing `preferEffectRecord` coverage and the selected implementation.
  For each proven family, demonstrate a failure naming the location, reason and
  replacement, then a pass after correction. Include aliases, shadowing, pipes,
  renamed locals, unrelated objects, project boundaries and protected files.
- [x] Run `bun run check`, `bun run check:changed` and `bun run check:full`.
  Prove selection for affected files including scratchpad and tooling. Capture
  hosted CI job links, tested head and base, actual execution versus cache, and a
  controlled regression that fails for this rule locally and on CI. Restore the
  clean tree and prove the same paths pass before merge.
- [x] Run the edit-hook tests for actionable hints on ambiguous cases and silence
  on compliant examples. Verify the approved Record trait, decision and standards
  entry, and run a focused trait check against representative files. Update
  [Effect-first](../../.agents/skills/effect-first-development/SKILL.md) and
  [Crispen](../../.agents/skills/crispen/SKILL.md) with a migrated example and
  counterexample each. Run `bun run beep docs check`.
- [x] Run `bun run beep docs packet goals/effect-record` and audit the final
  inventories, plan history, merged implementation PRs and proof links. Close
  through the [repository procedure](../README.md#running-a-goal-with-goal).

The [inventory audit](history/2026-12-16-audit.md) links the merged changes,
verification runs and final counts.

## Decisions

- [Exploration handoff](../../explorations/effect-record/decisions/2026-12-15-effect-record-scope.md)
- [All owned TypeScript](../../explorations/effect-record/decisions/2026-12-15-effect-record-corpus.md)
- [Direct equivalents](../../explorations/effect-record/decisions/2026-12-15-effect-record-equivalence.md)
- [Enforcement and advice](../../explorations/effect-record/decisions/2026-12-15-effect-record-enforcement.md)
- [Brief approval](../../explorations/effect-record/decisions/2026-12-15-effect-record-brief-matches.md)
