---
type: Decision
title: "Where a test states no expected value, the test-asserts sweep yields the value"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "yield* Effect.fromOption"
  - "assertSome with a value by a reader"
  - "Only the None shapes"
recommended: "yield* Effect.fromOption"
answer: "yield* Effect.fromOption"
---

# The test-asserts sweep yields the value

## Question

The `test-asserts` ledger holds 611 places in 180 files, such as `assertTrue(O.isSome(x))`. Only the `None` shapes
are a safe fix ([research 01](../research/01-law-census.md#2-the-shortlist)). Where the test states no expected
value, what does the reviewed codemod write?

## Answer

Benjamin chose "yield* Effect.fromOption"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **yield\* Effect.fromOption.** Also `Effect.fromResult(r)` and `yield* exit`. The test still fails when the value
  is absent, the codemod needs no value it cannot know, and the ledger empties in one sweep. The tests get no
  stronger than they are.
- **assertSome with a value by a reader.** Stronger tests; the sweep stops at each place for a person.
- **Only the None shapes.** The rest of the 611 stay for hand repair.

Recommended: the first. It is a reviewed codemod, so it runs as a sweep pull request, after `test-bodies` has made
each body a generator.

## Reversing it

A new answered decision that supersedes this one, before the sweep runs. After it, the places are found again by
searching the tests for the yielded forms.
