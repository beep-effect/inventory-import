---
type: Decision
title: "A rule can require a listed field to be empty"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Add an empty-only rule"
  - "List with full values"
  - "Leave it stopped"
recommended: "Add an empty-only rule"
answer: "Add an empty-only rule"
---

# A rule can require a listed field to be empty

I chose; the agent recommended the same.

Under `map capture`, the guard refused the own app's import confirm. The confirm's body carries `set` (`{}`) and
`clear` (`[]`), and neither path is listed. Listing them would not hold them: a scalar array item takes the array's
own path, so `clear: ["12.unitOfMeasure"]` passes once `body.clear` is listed.

- A rule gains an optional `emptyFields`, declared in the Target schema with its annotation, and checked to be a
  subset of the same rule's `fields`.
- The guard refuses a non-empty value at an `emptyFields` path and names the path. An empty array and an empty
  object pass. Anything else fails: a string, a number, a non-empty array, or an object with any key, even one whose
  values are themselves empty.
- Attack cases cover each kind of non-empty value: a string array, an object with a key, and a nested object that
  is empty but keyed.
- The own-app dev target lists `body.set` and `body.clear` as empty-only on the commit rule. The walk confirms the
  clean sample and takes it back under capture. The messy sample's confirm needs a non-empty `set` or `clear`, so
  the guard is expected to refuse it, and the trial records that refusal.
