---
type: Decision
title: "A CI refusal repeated on the next push counts each time"
date: 2026-12-10
state: answered
decides: goals/back-pressure#0
chose: orchestrator
asked: delegated
options:
  - "Count it twice"
  - "Once across pushes"
  - "Once per pull request"
recommended: "Count it twice"
answer: "Count it twice"
---

# A CI refusal repeated on the next push counts each time

**Question.** When the next push repeats the same mistake and CI refuses it again, how many refusals does the report count?

**Answer.** Count it twice. Each refusal counts until a join exists that does not need a path.

**Why.** Benjamin is away until about 2026-12-14 and gave the orchestrator every decision ("All decisions are for you"). The step 0 lane recommended this reading, and nothing in the records argues against it.

**Reversing it.** A later answered decision that supersedes this one; `bun run beep decisions list --unconfirmed` lists it for Benjamin's confirmation.
