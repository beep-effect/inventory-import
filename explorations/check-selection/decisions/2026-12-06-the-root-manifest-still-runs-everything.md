---
type: Decision
title: "The root package.json still runs everything, whole, for now"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#4
options:
  - "Yes, whole, for now"
  - "By field"
recommended: "Yes, whole, for now"
answer: "Yes, whole, for now"
---

# The root package.json still runs everything, whole, for now

## Question

The [decision on the run-everything list](2026-12-05-the-run-everything-list-narrows-on-all-four-paths.md) narrows
workspace manifests and `bun.lock`. Does the root `package.json` still make a change run everything?

## Answer

Benjamin chose "Yes, whole, for now"; the agent recommended the same (dialog, 2026-12-06).

The root manifest holds `workspaces`, `scripts` and `packageManager`, so it is a rule file. Seventeen of the last
33 lockfile merges also changed it ([research 04](../research/04-the-run-everything-list-by-path.md)), so this gives up
about half of the lockfile rule's gain.

## Options

- **Yes, whole, for now.** What the earlier decision said.
- **By field.** `catalog`, `overrides` and `patchedDependencies` follow the lockfile rule; a new narrowing with its own replay.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
