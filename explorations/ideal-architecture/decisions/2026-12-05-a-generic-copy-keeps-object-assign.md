---
type: Decision
title: "A generic copy keeps Object.assign where Struct.assign cannot carry its type"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep them"
  - "Concrete types"
  - "Ban it later"
recommended: "Keep them"
answer: "Keep them"
---

I chose to keep `Object.assign({}, x, patch)` at four copies in a generic function: `ReviewRow.withProblem`, and three
in the scratchpad's `Aggregation.behavior.ts`. The agent recommended the same. `Struct.assign`'s type cannot carry
those functions' generic signatures. At runtime the two copy the same own fields, and the misused-spread law does not
refuse `Object.assign`. I chose this over giving the four functions concrete types (a design change) and over a later
law banning `Object.assign` (which would bring the same design question back). Everywhere else a class instance is
still copied with `Struct.assign`
([decision](2026-12-05-a-class-instance-is-copied-with-struct-assign.md)).
