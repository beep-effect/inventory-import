---
type: Decision
title: "The model check stays removed: no operator subcommand replaces POST /system/ai-check"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
supersedes:
  - explorations/alchemy-domain/decisions/2026-12-17-the-model-check-moves-to-the-operator-command-line
options:
  - "Removal stands"
  - "Build the operator subcommand"
recommended: "Removal stands"
answer: "Removal stands"
---

Asked again for usage-11, to correct an earlier question.

**Question:** The question answered earlier today treated `POST /system/ai-check` as still in place. It was not: it
was removed on 12-15 by [decisions/2026-12-15-the-ai-check-endpoint-is-removed](../../../decisions/2026-12-15-the-ai-check-endpoint-is-removed.md),
together with the purpose `check`. Moving it to the operator command line would therefore mean building a new
`model-check` subcommand that spends one of the day's 40 calls and brings the purpose `check` back. Should the
removal stand, or should that subcommand be built?

**Answer:** I chose to let the removal stand; the agent recommended the same. usage-11 is closed with nothing to
build: the endpoint and its purpose are already gone, and `GET /system/status` still tells the operator whether the
model service answers.

**What it changes for the person:** nothing. No screen called the check, and the allowance has no way to be spent
that no screen uses.
