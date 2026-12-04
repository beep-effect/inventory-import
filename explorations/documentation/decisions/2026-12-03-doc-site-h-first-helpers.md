---
type: Decision
title: Allow h-first effect/ui rendering helpers
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow h-first helpers"
  - "Use one record"
  - "Provide both forms"
recommended: "Allow h-first helpers"
answer: "Allow h-first helpers"
decides: goals/doc-site#1
---

# Allow h-first effect/ui rendering helpers

How should the dual law handle a named effect/ui helper that takes the HTML builder first?

Allow a direct helper such as `CodeBlock(h, code)` when its first argument is the effect/ui view builder and it renders view content. Effect supplies the builder first. Ordinary functions with two arguments remain subject to the dual law.

Benjamin selected **Allow h-first helpers** after considering Use one record and Provide both forms. [Trial page](../research/09-a-trial-page-on-effect-ui.md)
