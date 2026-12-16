---
type: Decision
title: "Ported guard and TOML errors use their class names"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - 'Drop the name = "Error" overrides'
  - 'Keep name = "Error" set outside the class'
  - 'Keep name = "Error" with a Fallow exception'
recommended: 'Drop the name = "Error" overrides'
answer: 'Drop the name = "Error" overrides'
decides: goals/modeling-ports#5
---

I chose to drop the name overrides on glob’s and toml’s `GuardExceeded` and toml’s `RawTomlError`.
Their inherited error names identify the classes, and callers can continue matching on `_tag`.
The agent recommended the same.
