---
type: Decision
title: "The modeling ports bring only the files they reach of spdx, text, package-json, managed-section and markdown"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Only the files reached"
  - "All five, whole"
  - "Drop rdf, sbom, github-reporting"
recommended: "Only the files reached"
answer: "Only the files reached"
decides: goals/modeling-ports
---

# The modeling ports bring only the files they reach of five more packages

## Question

Three of the fourteen packages import packages Benjamin did not list: rdf imports `@beep/spdx` and `@beep/text`,
sbom imports `@beep/spdx` and `@beep/package-json`, and github-reporting imports `@beep/managed-section` and
`@beep/markdown`. At beep-effect `aeeca4c8146`, the files the fourteen reach in those five are 89 files and about
32,000 lines; markdown is 54 of the files. All five hold about 47,000 source lines and 41,000 test lines. What comes
over?

## Answer

"Only the files reached". The five arrive as packages of the same names (`@beep/spdx`, `@beep/text`,
`@beep/package-json`, `@beep/managed-section`, `@beep/markdown`) holding only the modules the fourteen reach, with
those modules' tests, under the same rules as the fourteen. All fourteen requested packages land.

- Rejected: "All five, whole" (about 88,000 more lines with no caller here) and "Drop rdf, sbom, github-reporting"
  (eleven packages now, the three later).
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: port the rest of each of the five in a goal of its own.
