---
type: Decision
title: "The three typed lint rules run as one law"
date: 2026-12-09
state: answered
decides: goals/type-aware-lint#3
chose: benjamin
asked: dialog
options:
  - "One law for the three"
  - "One law per rule"
  - "One law for every typed rule"
recommended: "One law for the three"
answer: "One law for the three"
---

# The three typed lint rules run as one law

## Question

[`type-aware-lint`](../../../goals/type-aware-lint/SPEC.md) puts three rules that read types into CI:
`typescript/no-base-to-string`, `typescript/no-useless-default-assignment` and `typescript/no-implied-eval`. CI
replays a typed run when nothing it reads has changed. When something has, one run cost about 30 s and 1.7 GB in the
[audit](../research/2026-12-05-type-aware-lint-audit.md). How should the three run?

## Answer

I chose "One law for the three"; the agent recommended the same. One new law holds the three rules in one profile,
each rule an error, and runs one type-aware oxlint pass. The `deprecated-apis` and `misused-spread` laws stay as they
are. The law leaves out app-map's `Shapes.test.ts` by name, for `no-implied-eval` only, as
[that decision](2026-12-08-no-implied-eval-is-a-ci-law-with-app-map-shapes-test-exempt.md) says.

## Why

The cost of a typed run is building the type information, not the number of rules. One run for three rules adds
about 30 s to a run whose inputs changed, instead of about 90 s. And the two laws already shaped stay untouched.

## Rejected

- **One law per rule**: the shape of today's two typed laws, but three typed runs, about 90 s of task time and up to
  about 5 GB at once.
- **One law for every typed rule**: the cheapest, since two runs go, but it rewrites `deprecated-apis` and
  `misused-spread` and their standards.

## Reversing it

A new answered decision splits the law, or folds the other typed laws into it, and supersedes this one.
