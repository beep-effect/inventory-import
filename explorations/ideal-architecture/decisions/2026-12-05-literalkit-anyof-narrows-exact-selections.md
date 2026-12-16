---
type: Decision
title: "LiteralKit.anyOf narrows exact selections"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Safe narrowing"
  - "Exact Effect parity"
recommended: "Safe narrowing"
answer: "Safe narrowing"
---

I chose safe narrowing for `LiteralKit.anyOf`. A fixed tuple of literal values gives the caller a type guard.
A selection built at runtime gives the caller a boolean. For example, an array typed as containing
`"up" | "down"` can hold only `"up"`. In that case `"down"` can reach the false branch, and the checker must allow it there.

The upstream implementation and its tests come from [beep-effect PR #3743](https://github.com/beep-effect/beep-effect/pull/3743).
