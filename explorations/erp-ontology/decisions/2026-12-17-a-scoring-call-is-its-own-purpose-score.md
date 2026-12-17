---
type: Decision
title: "A scoring call is its own purpose, Score, with the term score in the scheme"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "Add the term score"
  - "Count it as Suggest"
recommended: "Add the term score"
answer: "Add the term score"
---

### 181. Ratification of the term score

Asked as usage-10 (scored suggestions) of `goals/alchemy-domain-uptake` began.

**Question:** a scoring call needs a purpose to be counted under. The purposes map to the closed, ratified scheme
`inv:ModelCallPurposeScheme` (view, check, suggest). Does `ModelCallPurpose` gain `Score`, and the scheme a concept
`score`?

**Answer:** I chose to add the term; the agent recommended the same. `ModelCallPurpose` gains `Score`, and the scheme
gains `score` ("Suggestion score": a model call that rates how likely a proposed fix is right), ratified by this
decision (181), with the generated Turtle rebuilt. The day's count and the audit trail can tell a scoring call from a suggest call.

**Why:**
- What a call was for stays readable after the day is over.
- Rejected, counting it as Suggest: no ontology change, but a suggest call and a scoring call could no longer be told
  apart.
