---
type: Decision
title: "Where should authors get feedback about missing links?"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "One shared rule with local and CI diagnostics"
  - "Also require an Oxlint editor plugin"
  - "CI law and explicit audit only"
recommended: "One shared rule with local and CI diagnostics"
answer: "One shared rule with local and CI diagnostics"
---

# Where should authors get feedback about missing links?

## Answer

Benjamin chose the recommendation. Use a shared rule for the focused local lint on changed modules
and full-model CI diagnostics. Require parity tests wherever both have the same evidence.

## Rationale

A separate editor plugin adds integration and parity work before a shared check proves useful.
CI and an explicit audit alone defer feedback that could be given locally.

## Reversal

Supersede this decision and revise the parity tests and local invocation.
