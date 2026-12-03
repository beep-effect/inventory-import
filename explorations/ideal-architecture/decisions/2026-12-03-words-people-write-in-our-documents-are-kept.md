---
type: Decision
title: "Words people write by hand in our documents keep their spelling"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep, people write them"
  - "Rename and rewrite every file"
recommended: "Keep, people write them"
answer: "Keep, people write them"
---

Raised by [goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md), from its census. He was asked by
dialog, with the recommended option first.

- Question: words people write by hand in our own documents (Markdown frontmatter such as `state: answered` in some
  660 decision files, `status`, `reach`; a PLAN's status cells; `package.json`'s `beep.layer` and `beep.family`):
  rename them?
- Answer: "Keep, people write them (Recommended)". They are a format people type, like a command line's values:
  kept as they are and marked. JSON our tools generate (the doc model, `mutants.json`, test fixtures) is renamed.
  "I chose; the agent recommended the same."
- Rationale: no document rewrite for a spelling, and the words stay easy to type. Rejected: "Rename and rewrite every
  file" (some 800 files).
- Reverse: rewrite the documents and rename the marked members.
