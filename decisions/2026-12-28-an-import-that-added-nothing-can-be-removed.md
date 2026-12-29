---
type: Decision
title: "An import whose Import wrote nothing can be removed"
date: 2026-12-28
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow removing it"
  - "Keep it"
recommended: "Allow removing it"
answer: "Allow removing it"
governs:
  - packages/catalog/domain/src/Import/commands/RemoveImport.command.ts
  - packages/catalog/web/src/Upload/UploadStep.rules.ts
---

# An import whose Import wrote nothing can be removed

**Question.** May a person remove a reopened import whose Import wrote nothing?

**Answer.** Allow removing it. I chose; the agent recommended the same. No item came from it, so nothing in the
system is lost. The decisions made on its rows go with it, as for any removed import. Allowed only once that Import
is fully finished.

The other choice was to keep it: the import stays in the list with its result, as a record that someone pressed
Import, and the Remove button is hidden for it, so nobody presses it only to be refused.
