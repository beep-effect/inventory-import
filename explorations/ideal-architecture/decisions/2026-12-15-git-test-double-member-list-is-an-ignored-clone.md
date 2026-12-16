---
type: Decision
title: "Git's test double member list is an ignored clone"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#7
chose: benjamin
asked: dialog
options:
  - "Ignore entry, as ImportStore"
  - "Exempt test doubles from service-shape"
  - "Drop Git.makeTest"
recommended: "Ignore entry, as ImportStore"
answer: "Ignore entry, as ImportStore"
---

# Git's test double member list is an ignored clone

I chose; the agent recommended the same.

## Question

Wave D ports beep-effect's `@beep/git`. Its `Git` service has about 90 members, and two builders return the whole
`GitShape`: `makeShape`, the real one over a `ChildProcessSpawner`, and `Git.makeTest`, the test double that answers
each member from a stub or dies naming it. `laws service-shape` requires every builder to give each member as a
shorthand, never a spread of another shape, so both end with the same list of about 90 names. Fallow counts those two
lists as a clone group, and the goal allows no new exception without me.

## Answer

The clone group gets one `duplicates.ignoredClones` entry in `.fallowrc.jsonc`, with the reason written beside it, the
same as ImportStore's `dup:c2f7957a:2`: the service-shape law makes each whole builder list every member. No code
changes for it.

## What it does

- The law stays as it is, and `Git.makeTest` stays, so `Git.layerTest` and the ported `GitTestDouble` tests are kept.
- Only this one group is ignored. Every other clone in the wave is consolidated or given a similar-code verdict.
