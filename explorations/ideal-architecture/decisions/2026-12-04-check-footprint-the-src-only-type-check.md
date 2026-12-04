---
type: Decision
title: "Whether a package still type-checks its source alone"
date: 2026-12-04
state: open
options:
  - "One program where the options are the same, with a law that source imports nothing of the tests"
  - "Keep both programs"
recommended: "One program where the options are the same, with a law that source imports nothing of the tests"
decides: goals/check-footprint#10
---

Each of 40 packages type-checks two programs, `tsconfig.json` and `tsconfig.test.json`. In 28 of them the two have
identical compiler options and every file of the first is in the second, so the source is checked twice
([audit](../../../goals/check-footprint/AUDIT.md), "The heavy tasks").

What the source-only program proves that the other does not: that the source compiles with the test folder absent,
which would catch source leaning on a global or a module augmentation declared only under `test/`. A law that
refuses a source file importing or referencing anything under `test/` keeps most of that at a fraction of the cost.
In the other packages the options differ (no Node globals in browser source, for example) and both programs stay
whatever is chosen.

Asked when [check-footprint](../../../goals/check-footprint/SPEC.md)'s first step has measured what one program
costs.
