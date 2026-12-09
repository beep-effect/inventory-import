---
type: Decision
title: "Manifests, the lockfile, the classifier's folder and the two document folders stop running everything"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All four"
  - "All but manifests and the lockfile"
  - "Only the two document folders"
recommended: "All four"
answer: "All four"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-three-main-a-change-to-the-rules#every manifest runs everything"
---

# The run-everything list narrows on all four paths

## Question

Four paths run every job though little reads them: any `package.json` or `bun.lock` (33 of 120 runs), the
classifier's whole `Check/` folder (13 of 120), and the root `decisions/` and `.agents/` folders (11 of 120; 191
decision files) ([research 02](../research/02-what-this-repository-runs-today.md), gaps 4, 5 and 12). Which narrow?

## Answer

Benjamin chose "All four"; the agent recommended the same (dialog, 2026-12-05).

- A manifest is a change to its own workspace, read on the union of `main`'s graph and the branch's, so a pull
  request cannot loosen its own rules.
- `bun.lock` reaches the workspaces whose resolved packages changed.
- Of the classifier, only its rule files run everything.
- The root `decisions/` and markdown under `.agents/` are documents.

"Every manifest runs everything", from change classification round three, is superseded in that part. A change to
the workflows that ask, or to the rules, still runs everything.

## Options

- **All four.**
- **All but manifests and the lockfile.** About one run in four keeps running everything.
- **Only the two document folders.**

Recommended: the first.

## What a goal must settle before it builds this

How the lockfile's diff is read per workspace, which files of `Check/` are rules, and a replay over merged pull
requests showing no job the narrower list would have skipped was red.

## Reversing it

A new answered decision that supersedes this one puts a path back on the list.
