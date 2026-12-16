---
type: Decision
title: "A routine refusal is one log line with no stack"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/primitive/observability/src/Logging.ts#logReporter
reversal: "Remove the declarations; the reporter writes each refusal with its stack again."
---

Question: how the roughly 30 typed refusals with a 401, 403, 404, 409 or 429 status are logged. Today each is an
Info line with a full stack, because none says how it is reported.

Answer: each refusal class declares its reporting: one line naming who acted and what was refused, Warn for 409 and
429 and Info for the rest, never a stack. Only a defect carries a stack, at Error. A law requires every 4xx error
class to declare it. "I chose; the agent recommended the same."

Rationale: `config-and-logs.md` asks the log to name who acted and what failed, and a defect must be findable.
Rejected: not logging refusals (who was refused what would be answerable from traces only, which no deployed stage
exports today), and leaving them as they are.

Not verified: that `override readonly [ErrorReporter.ignore]` or a severity key type-checks on an `S.TaggedError`
class (research 03).
