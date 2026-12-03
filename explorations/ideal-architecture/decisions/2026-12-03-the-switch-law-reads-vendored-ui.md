---
type: Decision
title: "The switch law reads vendored UI"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Include vendored UI"
  - "Keep vendored UI excluded"
recommended: "Include vendored UI"
answer: "Include vendored UI"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-no-switch-statements-in-owned-code#the exclusion for vendored UI"
---

I chose to keep the [November 20 ruling](../DECISIONS.md#2026-11-20--no-switch-the-vendored-components-included).
The switch law checks the vendored UI components and hooks. They already contain no switch statements, and a future
vendored update that introduces one will fail the check. The agent recommended the same.
