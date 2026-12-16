---
type: Decision
title: "The rehearsal Workflow's operation words stay lowercase"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep, marked literal"
  - "Rename to PascalCase"
recommended: "Keep, marked literal"
answer: "Keep, marked literal"
---

# The rehearsal Workflow's operation words stay lowercase

## Question

The rehearsal Workflow's payload words `capture`, `restore` and `identify` in
`apps/model/src/internal/rehearsalWorkflow.ts` fail the literal-case law, which asks for PascalCase. An operator types
them by hand from the runbook in `goals/security-audit/history/2026-12-05-private-model-rehearsal.md`. Keep or rename?

## Answer

Keep them, each marked `// literal-case:` as a word the operator types. The runbook and the operator's calls stay as
written.
