---
type: Decision
title: "Approve scoped non-production GitHub.stack.ts apply after staging activation"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "Approve scoped apply after #1932 activation -- Reconciles those non-production GitHub settings and adopts the 5 rulesets (adding Not held to main) once #1932 activates staging and the dry-run is re-confirmed unchanged, with zero production, delete, or replace rows."
  - "Keep apply held and retain current live settings -- Leave GitHub.stack.ts dry-run only and keep existing live GitHub settings untouched."
recommended: "Approve scoped apply after #1932 activation -- Reconciles those non-production GitHub settings and adopts the 5 rulesets (adding Not held to main) once #1932 activates staging and the dry-run is re-confirmed unchanged, with zero production, delete, or replace rows."
answer: "Approve scoped apply after #1932 activation -- Reconciles those non-production GitHub settings and adopts the 5 rulesets (adding Not held to main) once #1932 activates staging and the dry-run is re-confirmed unchanged, with zero production, delete, or replace rows."
---

# Approve scoped non-production `GitHub.stack.ts` apply after staging activation

## Question

A dry-run of `GitHub.stack.ts` at `c555055522` with `--adopt` and real inputs (`--include Repository, Main, MergeQueueBranches, ReferencePoint, ReleaseBranches, ReleaseTags, TurboCache*, Preview*, Staging*`) shows 10 creates (existing repository, three environments, three cache settings, two staging boundaries, and preview agent token), 8 updates (preview and staging account IDs and secrets plus cache write secret), and 5 ruleset adoptions (including adding `Not held` to `main`), with zero deletes, zero replacements, zero production rows, and no staging activation change. Once [PR #1932](https://github.com/beep-effect/inventory-import/pull/1932) activates staging and that scoped dry-run is re-confirmed unchanged, should [goals/consoles-as-code Step 3](../../../goals/consoles-as-code/PLAN.md) apply only those non-production GitHub rows?

## Answer

I chose; the agent recommended the same. After [PR #1932](https://github.com/beep-effect/inventory-import/pull/1932) activates isolated staging and a fresh dry-run confirms the scoped `--include Repository, Main, MergeQueueBranches, ReferencePoint, ReleaseBranches, ReleaseTags, 'TurboCache*', 'Preview*', 'Staging*'` plan is unchanged (10 creates, 8 updates, 5 ruleset adoptions, zero deletes, replacements, or production rows), run only that non-production apply to reconcile GitHub settings and add `Not held` to `main`. Leave the full apply (including production credentials) excluded.

## Rationale

Reconciling only the non-production GitHub rows adds the `Not held` check to `main` and brings repository, environment, cache, preview, and staging settings under declarative code with zero destructive operations, while preserving the December 9 isolated-verification prerequisite until `#1932` finishes activating staging.

- **Rejected — Keep apply held and retain current live settings:** Leaves non-production GitHub settings unmanaged and leaves `Not held` absent from `main`'s ruleset even after staging is verified.

## How to reverse

Hold or revert the `GitHub.stack.ts` apply before execution, or update `GitHub.stack.ts` in a follow-up PR to restore prior ruleset/environment declarations if live settings need adjustment.
