---
type: Brief
title: Connect schemas and their inputs, then review every module
description: A proposed check for missing companion links and a bounded review of all first-party JSDoc.
---

# Connect schemas and their inputs, then review every module

## Problem

A correct link can still point to the wrong schema. A module with no links passes link validation.
The [account example](research/01-links-today.md) shows both problems. A queue of changed code
cannot establish that someone considered every existing block.

## Appetite

First prove the relationship in one package, including a negative fixture where names collide.
Then run one package through both readers and measure time, corrections and false positives before
scaling. Budget three review rounds per batch. This exploration ends at a design and test plan.

## Sketch

### Account for every file and block

Start with git's tracked and non-ignored first-party JS and TS modules, including JSX, TSX, module
variants and handwritten declarations. Classify each file exactly once by workspace owner or root.
List generated and vendored paths with the rule that excluded each. Reconcile the set against
[DocExtract.service.ts](../../packages/tooling/tool/cli/src/commands/Docs/DocExtract.service.ts).
It reads package source only. Add a review inventory for the rest without publishing tests or configs.

Record module headers, exported declarations, overloads, namespace members and all other JSDoc,
including private blocks and files with no exports. Map aliases, twins and re-exports to their owner
while retaining separately written blocks. Distinguish an exempt missing block from a required one
that needs repair. Fail inventory reconciliation for missing paths, parse errors, duplicate identities
and unassigned blocks. See [scope](decisions/2026-12-15-scope.md).

### Derive the expected links before reading the actual ones

1. Establish a schema value through the checker and its schema type, including classes and transformed
   values. Follow declaration identities through merged namespaces and exports. Require a directly
   owned exported type alias or interface named `Encoded`. Never infer ownership from a suffix or a
   matching string. Report uncertain classifications for review with evidence.
2. Emit two ordered pairs of canonical record IDs. Compare each against resolved targets in that
   source's `@see` tags. A display label, prose mention, signature, fence, self-link, unrelated
   `Encoded` or the other direction cannot satisfy it. Preserve DOC-9 validation for every written link.
3. Report source span, direction, expected qualified target, actual target and an example correction.
   Keep the purpose human-written. Flag duplicate destinations and vague reasons for review. Check
   the reason against the actual schema transformation, including cases where both shapes agree.
4. Inventory further candidates separately, such as constructors and their results, guards and their
   narrowed types, alternative failure modes and sibling operations. For each family sample positives
   and counterexamples, document direction and reader benefit, and obtain a decision before enforcement.

See [required relationships](decisions/2026-12-15-required-relationships.md),
[first family](decisions/2026-12-15-first-family.md) and [link form](decisions/2026-12-15-link-form.md).


### Give authors the same result locally and in CI

Put one pure comparison beside [DocLinks.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/DocLinks.check.ts).
Feed it expected pairs, resolved tags and source spans. The focused custom lint uses the changed modules
and their owner and target indexes. Include both ends of a changed relation. Wire it into the existing
changed-file checks. Defer incomplete evidence explicitly to full-model CI. Never call a partial scan
clean when a required dependency is unavailable.

Run identical fixtures through both callers and compare sorted rule IDs, locations, directions and
expected targets wherever evidence matches. Include the wrong-but-resolved target from the trial.
Keep the diagnostic actionable, for example “SeedAccount needs a link to SeedAccount.Encoded.
Explain which fields the caller supplies.” See [shared check](decisions/2026-12-15-shared-check.md).

### Roll out without an allowance file

Compute missing directed pairs on the merge base and proposed tree using the same checker version,
including files with zero written links. Compare by package, module, canonical owner, member and
direction, never offsets or counts. A new pair with one direction missing fails even if another gap
was fixed. A moved or renamed pair must be complete under its new identity. Fail an unavailable
comparison explicitly. Keep existing validity checks at zero. Once the full inventory has no gaps,
remove the comparison and test absolute zero. See [rollout](decisions/2026-12-15-rollout.md).

### Review unchanged blocks too

Extend [DocLoop.task.ts](../../packages/tooling/tool/cli/src/commands/Docs/DocLoop.task.ts) with a
full-inventory input. Keep [the stale queue](../../goals/doc-loop/SPEC.md) for subsequent changes.
A stale queue with no entries proves nothing about the initial pass.

1. Start from a checked commit. Assign disjoint modules within one package. Give the first read-only
   reviewer each block, declaration, surrounding code, resolved links and candidate neighbors.
   Ask what the reader would do next and why. Record an edit, keep, standalone or exemption with
   evidence for every item. A useful inline link explains a concept where it first matters.
2. Give an independent reader the same source before showing the first verdict. Compare both lists
   against the entire inventory. Require a concrete missed destination, misleading purpose, redundant
   link or other actionable finding with file, symbol, evidence, remedy and acceptance check.
3. Deduplicate findings. Assign each file to one fixer. Edit only documentation, preserving annotation
   leads, examples, Gotchas and hazard comments. Recheck the diff for non-comment changes. Run link,
   block, example and package checks, commit and have the second reader inspect the resulting text.
4. Keep a receipt per item with revision, path, stable identity, block and source hashes, relevant
   target identities, both verdicts, finding status and check results. Resume only matching work.
   Requeue affected neighbors when a target moves or its contract changes. A second unchanged run
   should have no work. A missing second verdict or an unresolved disagreement keeps the batch open.
5. Stop after three unresolved rounds and escalate with examples. Require zero unresolved required
   findings, complete receipts and green checks before closing a batch. Keep judgment out of CI.
   Use one PR per package per sweep as in [doc-migration](../../goals/doc-migration/SPEC.md).
   Reconcile all batches against a fresh repository inventory before declaring the sweep finished.

See [review proof](decisions/2026-12-15-review-proof.md). This adapts the quality-review-fix-loop
skill's review, triage, repair and recheck cycle to two independent documentation readers.

## Rabbit holes

- A symbol can resolve without a published anchor. [The renderer](../../apps/docs/src/Reference.rules.ts)
  falls back to a code label. [The graph](../../apps/docs/src/ReferenceGraph.rules.ts) reads related
  destinations from `api.see`. Test actual HTML and Markdown destinations in both directions and
  graph targets for public records. Check editor navigation separately for internal records.
- Cache invalidation must include the target index. Change only a target in another package and
  verify its callers are checked even if their source hash is unchanged.
- A namespace named like a schema may be unrelated. Test nested namespaces, alias re-exports,
  same-named members in different files, non-schema values, missing members and a type-only twin.
  Test a purpose missing after `for`, a broken inline target and a link inside a code example.

## No-gos

No blanket link quota, fabricated purpose, runtime import for navigation, duplicated twin heading,
model call in CI, permanent debt ledger or changes to the vendored kit. Keep the existing tag set.
Do not rewrite the repository or launch the sweep as part of opening this packet.

## Map

Graduated on 2026-12-15. The first slice pairs the two account schemas with the right members
using the checker before reading any tags. Test the wrong destination from the trial.

| Goal | Start when | Existing code and new work |
| --- | --- | --- |
| [Inventory](../../goals/doc-link-inventory/SPEC.md) | First | Reuse [source records](../../packages/tooling/tool/cli/src/commands/Docs/DocSource.rules.ts) and [schema recognition](../../packages/tooling/tool/cli/src/commands/Docs/DocFacets.rules.ts). NET-NEW expected pairs and file reconciliation. |
| [Law](../../goals/doc-link-law/SPEC.md) | Inventory proves identity | Extend [link validation](../../packages/tooling/tool/cli/src/commands/Laws/DocLinks.check.ts). NET-NEW shared diagnostics and merge-base comparison. |
| [Sweep](../../goals/doc-link-sweep/SPEC.md) | Regressions fail | Extend [the loop](../../packages/tooling/tool/cli/src/commands/Docs/DocLoop.task.ts). NET-NEW full review receipts, pilot and rollout. |
