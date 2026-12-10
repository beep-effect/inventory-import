---
type: Decision
title: "The current-address confirmation keeps native validation"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep native validation for this step"
  - "Use the managed form layer"
recommended: "Keep native validation for this step"
answer: "Keep native validation for this step"
decides: goals/form-element-decoding#3
---

The Change Email step accepts a current-address code and the new address together. Benjamin chose to preserve browser validation, feedback and reset behavior for this two-box action. Decode both named fields from the same submission.
