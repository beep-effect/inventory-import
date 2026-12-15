---
type: Decision
title: "Pilot covers denied named package edges from the boundary law table"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Named package edges denied outright by the boundary law's table"
  - "Also research resolver-aware editor diagnostics for relative paths, exports, and declaration checks"
recommended: "Named package edges denied outright by the boundary law's table"
answer: "Named package edges denied outright by the boundary law's table"
---

# Pilot covers denied named package edges from the boundary law table

## Question

[Report 02](../research/02-boundary-checks.md) showed native Oxlint patterns handle named package edges cleanly, whereas relative imports, exports, and declaration checks require resolver awareness beyond name patterns and are already enforced by the boundary law ([report 03](../research/03-generated-override-trial.md)). Which cases should the pilot own?

## Answer

Named package edges denied outright by the boundary law's table. Benjamin chose; the agent recommended the same. The pilot covers named package imports denied by the boundary law's table while leaving relative paths, exports, manifest-only violations, and package exceptions to the existing boundary law and its tests.

## Rationale

Scoping the pilot to named package edges leverages native Oxlint's proven path without building custom resolver diagnostics in the editor for rules the boundary law already verifies accurately.

- **Rejected — Also research resolver-aware editor diagnostics for relative paths, exports, and declaration checks:** Expands editor coverage, at the cost of extra resolver complexity for checks the boundary law already enforces.

## How to reverse

Record a new decision expanding the pilot or opening follow-on research for resolver-aware editor diagnostics.
