---
type: History
title: Package and value tests
description: Step 1 starts with the generated contract and domain packages and eight tests for the public model.
---

# Package and value tests

[PR #1938](https://github.com/beep-effect/inventory-import/pull/1938) starts from `c555055522`.
The context generator offered both layers and registered both workspaces. The first
[commit](https://github.com/beep-effect/inventory-import/commit/341040f29764640d6ae8eee76b366ff469c7ab69)
ran seven domain tests and one contract test locally. All eight failed individually.
The domain export map lacked its private path guard. The remaining tests imported the values
and catalogs that Step 1 will supply.

The [hosted Fallow audit](https://github.com/beep-effect/inventory-import/actions/runs/49635404659/job/152868843293)
reported seven unresolved catalog imports and sixteen unresolved value and state imports.
The two warnings concern root development dependencies already present on the base branch.
The [security report](https://github.com/beep-effect/inventory-import/pull/1938#issuecomment-7748365406)
found no candidates on changed lines. The audit does not establish that hosted Vitest ran the eight tests.
