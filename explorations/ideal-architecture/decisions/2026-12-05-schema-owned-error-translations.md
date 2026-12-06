---
type: Decision
title: Name pure error translations for the failing operation
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Name the operation
  - Use mapError everywhere
  - Keep this as guidance
recommended: Name the operation
answer: Name the operation
decides: goals/schema-owned-operations
---

A tagged error owns a pure translation from a known source error and explicit context into itself. Use `mapError` for a single unambiguous translation. Name the operation on a class with several translations, as in `CommandFailed.mapRemoveError(path)`. Keep the source failure type, constructor formatting and existing error-channel behavior. Use the typed curried builder in `@beep/utils/Errors` when both pipe and data-first application are appropriate. Service lookup, retries, recovery and the decision whether to fail belong to the calling workflow.
