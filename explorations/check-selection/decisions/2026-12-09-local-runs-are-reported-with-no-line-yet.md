---
type: Decision
title: "Local runs are reported, with no line yet"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "Report it, no line yet"
  - "Same 10% line locally"
  - "CI only"
recommended: "Report it, no line yet"
answer: "Report it, no line yet"
---

# Local runs are reported, with no line yet

## Question

The workstation's record held 654 check runs from 2026-12-04 to 2026-12-09 and does not say which files a `check:changed` run covered, so its waste cannot be judged ([report 05](../research/05-what-twenty-merged-pull-requests-ran.md)). Does the measure cover local runs?

## Answer

Benjamin chose "Report it, no line yet"; the agent recommended the same (dialog, 2026-12-09).

Each local check record gains the changed paths, paths only, and the report prints the local task time a change could not fail. Benjamin sets a line after a week is read. What the local commands run stays check-selection's step 5.

## Rationale

The same 10% line from the start would be set on a number nobody has read. Leaving the record as it is keeps half of his request unmeasured.

## How to reverse it

A new decision that sets the local line, or drops the paths from the record.
