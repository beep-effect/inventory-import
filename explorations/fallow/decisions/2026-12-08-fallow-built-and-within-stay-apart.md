---
type: Decision
title: "The app CLI's `built` and tool-cli's `within` stay two copies, recorded as intentional duplication"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept the verdict"
  - "Export from tool-cli"
  - "Move to a shared package"
recommended: "Accept the verdict"
answer: "Accept the verdict"
decides: "goals/fallow-burndown#5"
---

# The app CLI's `built` and tool-cli's `within` stay two copies, recorded as intentional duplication

Question: `built` in apps/inventory/cli's test support and `within` in `@beep/tool-cli`'s `Hook.task` each build a
layer for one run and provide it. The app's tests may not import tool-cli source (its package exports only `./Root`),
and `Effect.provide` with a layer is refused by the `strictEffectProvide` diagnostic.

Answer: keep both, with the intentional-duplication verdict in `.fallow/similar-code-verdicts.json`. Benjamin chose
this; the agent recommended the same.

Rejected: a test-support export from `@beep/tool-cli`, which widens its public surface for a few lines; and moving the
helper into a shared foundation package.

Reverse: share one copy by a new decision.
