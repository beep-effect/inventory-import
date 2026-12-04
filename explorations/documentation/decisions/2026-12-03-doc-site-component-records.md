---
type: Decision
title: Export documentation components in a record
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Export a record"
  - "Allow direct exports"
  - "Wait for upstream"
recommended: "Export a record"
answer: "Export a record"
decides: goals/doc-site#1
---

# Export documentation components in a record

How should the reference export a component defined with effect/ui?

Export each module’s components in a record, such as `Components.Page`. This form passed the trial and is the pattern used by the taxonomy explorer. It preserves the existing compiler profile.

Benjamin selected **Export a record** after considering Allow direct exports and Wait for upstream. [Trial page](../research/09-a-trial-page-on-effect-ui.md)
