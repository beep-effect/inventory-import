---
type: Decision
title: "Declared inputs and the workspace graph select the checks; change kinds are computed labels"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Inputs and the graph select; kinds are labels"
  - "Change kinds select"
  - "Kinds first, the graph within"
recommended: "Inputs and the graph select; kinds are labels"
answer: "Inputs and the graph select; kinds are labels"
---

# Inputs and the graph select; kinds are labels

## Question

Benjamin's request speaks of checks that follow "a kind of change", and
[change-taxonomy](../../change-taxonomy/README.md) leaves the change classes open as the seed of a change ontology.
What does the selecting: the files each check declares it reads and the workspace graph, or a vocabulary of kinds?
beep-effect's route of 28 kinds skipped work on 2.4% of 5,083 heads, and 33.55% of its classified changes were
"unknown" ([research 01](../research/01-how-beep-effect-selects-checks.md)).

## Answer

Benjamin chose "Inputs and the graph select; kinds are labels"; the agent recommended the same (dialog, 2026-12-05).

- Every check declares the files it reads. A check runs when the diff touches one of them, directly or through the
  workspace graph.
- A change class is computed from that same answer and written as a mark, for reading and querying. No gate reads it.
- A new check declares its inputs and needs no new kind.

Change classification round one ("the profile only, no change atoms; relevance by the workspace graph") stands and
is extended from jobs to checks. The change-taxonomy decision that labels are computed marks is the other half of
this one.

## Options

- **Inputs and the graph select; kinds are labels.** One source of truth, the declarations the cache already hashes.
- **Change kinds select.** A table people can read; it must be kept in step with the code by hand, and an unknown
  path runs everything.
- **Kinds first, the graph within.** Two vocabularies to keep in agreement, which beep-effect's report names as its
  main regret.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one and round one, before a goal builds a table of kinds.
