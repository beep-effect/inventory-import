---
type: Exploration
title: JSDoc interconnections
description: How to make schema companions easy to find and review every first-party module for useful links.
status: graduated
stage: graduated
next: Prove companion detection in doc-link-inventory before enabling enforcement.
---

# JSDoc interconnections

A reader looking at a schema should be able to find its input shape. A reader starting from that
shape should be able to find the validation and transformations the schema applies.

[What a reader can follow today](research/01-links-today.md) compares Effect and our checks.
[The brief](BRIEF.md) describes the law, the local lint and the review sweep. This packet extends
[documentation](../documentation/README.md). It leaves the live standard and source blocks unchanged.

## Goals

Benjamin [approved graduation](decisions/2026-12-15-graduate-jsdoc-interconnections.md) on 2026-12-15.
Start with [the inventory](../../goals/doc-link-inventory/SPEC.md), then
[the law](../../goals/doc-link-law/SPEC.md), then [the sweep](../../goals/doc-link-sweep/SPEC.md).

Run `bun run beep docs links explorations/jsdoc-interconnections` for current status or
`rg -l '^from: explorations/jsdoc-interconnections$' goals -g SPEC.md` for the specifications.

## Deferred questions

Which additional families merit mandatory links depends on the inventory's counterexamples and
the pilot readers' evidence. How large a review batch should be depends on pilot timings and
disagreements. Neither question blocks identifying schema companions.

## Trail

- 2026-12-15 — Compared Effect's Schema module with DOC-9, the extractor and the stale queue.
- 2026-12-15 — Benjamin settled the first required pair, link form, scope, rollout, shared diagnostics and independent review.
- 2026-12-15 — Both directions resolved in the access domain. A deliberately wrong destination resolved too.
- 2026-12-15 — Graduated into three goals and began the inventory in a dedicated worktree.
