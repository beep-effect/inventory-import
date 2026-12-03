---
type: Decision
title: "A bare type alias has a written category"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Written by hand"
  - "Generated models"
recommended: "Written by hand"
answer: "Written by hand"
---

Classifying the 47 type aliases in catalog-domain raised whether their syntax establishes their role. He was asked by dialog, with the recommended option first, and chose it.

- Question: How does a bare type alias get its category?
- Answer: "Written by hand (Recommended)". The author writes the category. An alias of `Layer.Layer` still generates `layers`.
- Rationale: Nineteen of the 47 aliases describe something other than a data shape. “Generated models” would override the category their authors wrote.
- Reverse: Generate `models` for bare type aliases and revise the tags on the affected records.
