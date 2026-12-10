---
type: Decision
title: "Text conditions are not offered on a property that lists its values"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: listed properties offer value/set conditions, not contains/starts-with/ends-with."
  - "Also offer text conditions on listed properties."
recommended: "Keep as built: listed properties offer value/set conditions, not contains/starts-with/ends-with."
answer: "Keep as built: listed properties offer value/set conditions, not contains/starts-with/ends-with."
---

# Text conditions are not offered on a property that lists its values

Rule R29: a property with a closed list of values (People `role`, Result `status`, Match `how`) offers exact value and
set conditions ("is", "is not", "is any of", "is none of") rather than substring text conditions ("contains",
"starts with", "ends with").

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep R29 as built.

Rejected: adding substring text conditions to listed properties, which duplicates the closed value picker and invites
typos against translated labels.

To reverse: allow text operators on listed properties in `QueryEdit.rules.ts`, in a new decision that supersedes this
one.
