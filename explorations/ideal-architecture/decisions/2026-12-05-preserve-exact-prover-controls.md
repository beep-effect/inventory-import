---
type: Decision
title: Preserve the source forms an Alchemy patch proof exercises
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Keep exact controls
  - Move all to statics
recommended: Keep exact controls
answer: Keep exact controls
decides: goals/schema-owned-operations
---

An Alchemy patch proof that tests recognition of the expression `S.is(SomeSchema)(value)` keeps that expression. Identify each retained control and the behavior it proves. Ordinary test assertions, fixture setup and helpers follow the ownership rule, including in the same file as a control.
