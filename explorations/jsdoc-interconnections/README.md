---
type: Exploration
title: JSDoc interconnections
description: How to make schema companions easy to find and review every first-party module for useful links.
status: active
stage: shape
next: Test detection across aliases and re-exports after the successful two-way resolution trial.
---

# JSDoc interconnections

A reader looking at a schema should be able to find its input shape. A reader starting from that
shape should be able to find the validation and transformations the schema applies.

[What a reader can follow today](research/01-links-today.md) compares Effect and our checks.
[The brief](BRIEF.md) describes the law, the local lint and the review sweep. This packet extends
[documentation](../documentation/README.md). It leaves the live standard and source blocks unchanged.

## Next question

Can the checker infer the expected owner and member without any links, even with two `Encoded` declarations in the
same file, merged declarations, package aliases and re-exports? Prove this on the account module
and counterexamples before using the result to block changes.

## Trail

- 2026-12-15 — Compared Effect's Schema module with DOC-9, the extractor and the stale queue.
- 2026-12-15 — Benjamin settled the first required pair, link form, scope, rollout, shared diagnostics and independent review.
- 2026-12-15 — Both directions resolved in the access domain. A deliberately wrong destination resolved too.
