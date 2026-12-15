---
type: Decision
title: Detector versions stay in MAJOR.MINOR.PATCH form
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep MAJOR.MINOR.PATCH only"
  - "Allow prerelease and build metadata"
  - "Allow prerelease only"
recommended: "Keep MAJOR.MINOR.PATCH only"
answer: "Keep MAJOR.MINOR.PATCH only"
reversal: Revisit candidate identity and compatibility before accepting suffixes.
governs:
  - packages/foundation/modeling/epistemics/src/Contradiction/ContradictionModel.ts#makeContradictionMatchBasis
---

The detector version contributes its exact text to the candidate key. Benjamin chose to keep the existing three decimal components without leading zeroes. The shared SemVer grammar validates the digits without converting them to numbers.
