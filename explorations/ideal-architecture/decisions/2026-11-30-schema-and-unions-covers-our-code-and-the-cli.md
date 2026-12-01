---
type: Decision
title: "Schema and unions covers our code and the CLI"
date: 2026-11-30
state: answered
---

Asked by dialog on 2026-11-30, for [schema-and-unions](../../../goals/schema-and-unions/SPEC.md), with the census
counts: 1,160 places in 1,342 source files. Our own packages hold 605, the repository's CLI 430, the vendored
data-grid and data-table files 105, and the kit files copied from beep-effect 20. He chose the option the agent
recommended.

- Question: which code does the goal rewrite?
- Answer: "Ours + CLI (Recommended)". The goal covers 1,035 places. The CLI goes last, because it holds the laws.
  The vendored ui files stay as they are. The 20 kit places are offered to beep-effect and come back by
  `bun run beep vendor sync`.
- Rejected: our packages only (430 places in the CLI stay parsed by hand). Everything, with the vendored files
  changed as marked local changes (the files drift further from their registry).
- Where: the goal's SPEC, "Non-goals", and its census files.
- Reverse: add a lane for the vendored files, or drop the CLI's lane.
