---
type: Decision
title: "A CI refusal's written time is unknown"
date: 2026-12-10
state: answered
decides: goals/back-pressure#0
chose: orchestrator
asked: delegated
options:
  - "Unknown"
  - "The commit time"
  - "The job's start"
recommended: "Unknown"
answer: "Unknown"
---

# A CI refusal's written time is unknown

**Question.** For a refusal CI reports, what time does `bun run beep check pressure` record as the mistake's write?

**Answer.** Unknown. The commit time is later than the write, and the edit record has no path that joins a CI job, so the report leaves the write unknown instead of guessing.

**Why.** Benjamin is away until about 2026-12-14 and gave the orchestrator every decision ("All decisions are for you"). The step 0 lane recommended this reading, and nothing in the records argues against it.

**Reversing it.** A later answered decision that supersedes this one; `bun run beep decisions list --unconfirmed` lists it for Benjamin's confirmation.
