---
type: Decision
title: "A CI refusal is read at the session's first call that returns its log"
date: 2026-12-10
state: answered
decides: goals/back-pressure#0
chose: orchestrator
asked: delegated
options:
  - "The session's first call that returns the log"
  - "The job's end"
  - "Leave both ends unknown"
recommended: "The session's first call that returns the log"
answer: "The session's first call that returns the log"
---

# A CI refusal is read at the session's first call that returns its log

**Question.** For a refusal CI reports, what counts as the moment it was read?

**Answer.** The session's first call that returns the log. The job's end stays recorded as the time of the refusal.

**Why.** Benjamin is away until about 2026-12-14 and gave the orchestrator every decision ("All decisions are for you"). The step 0 lane recommended this reading, and nothing in the records argues against it.

**Reversing it.** A later answered decision that supersedes this one; `bun run beep decisions list --unconfirmed` lists it for Benjamin's confirmation.
