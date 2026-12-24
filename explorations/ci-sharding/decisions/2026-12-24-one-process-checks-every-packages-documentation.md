---
type: Decision
title: "One process checks the documentation of every package, and one writes their generated files"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Docs and generated files"
  - "Docs only"
  - "Keep one task per package"
recommended: "Docs and generated files"
answer: "Docs and generated files"
decides: goals/five-minute-jobs
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-10-the-documentation-laws-build-their-models-in-one-pass#a cache entry for each package"
---

# One process checks every package's documentation

## Question

CI starts about 240 small tasks to check the documentation of 120 packages, and two more for each package to write
its examples and Encoded files. The decision of December 10 kept a cache entry for each. May one process do all
packages instead?

## Answer

Benjamin chose "Docs and generated files"; the agent recommended the same.

The shared TypeScript pass of December 10 stays. The tasks after it become one: the same laws read the same files. On
a pull request an unchanged package's result is no longer replayed. That rarely happens today, since any source edit
changes every package's fingerprint.

## Options

- **Docs and generated files.** Predicted, not measured: the documentation checks fall from about 130 seconds to about
  25, and the longest package job by about 50.
- **Docs only.** The generated files keep their tasks, and a package job may need another runner.
- **Keep one task per package.** The documentation laws would need a second runner.

## Reversing it

The per-package scripts stay for a person at a terminal, so a task for each package can be declared again.
