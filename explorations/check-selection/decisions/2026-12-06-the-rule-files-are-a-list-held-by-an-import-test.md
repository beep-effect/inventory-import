---
type: Decision
title: "The classifier's rule files are an explicit list, held true by a test of imports"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#4
options:
  - "Explicit list plus an import test"
  - "Explicit list only"
  - "The whole CLI src/"
recommended: "Explicit list plus an import test"
answer: "Explicit list plus an import test"
---

# The classifier's rule files are an explicit list, held true by a test of imports

## Question

Only the classifier's rule files run everything. Five rule files live outside `Check/` and are on no list
([research 04](../research/04-the-run-everything-list-by-path.md), section D). How is the list kept true?

## Answer

Benjamin chose "Explicit list plus an import test"; the agent recommended the same (dialog, 2026-12-06).

The rule files are a named list, and a test fails when a module the classifier or the plan imports inside the CLI is
neither on the list nor named as exempt.

## Options

- **Explicit list plus an import test.** A new import fails the test.
- **Explicit list only.** Simple; goes stale silently.
- **The whole CLI src/.** Safe and wider than today's folder.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
