---
type: Decision
title: "Whether deployed Workers cancel a dropped request's handler stays open"
date: 2026-12-11
state: answered
chose: orchestrator
asked: delegated
options:
  - "Leave it open"
  - "A small exploration"
  - "Look on the next preview"
recommended: "Leave it open"
answer: "Leave it open"
---

# Whether deployed Workers cancel a dropped request's handler stays open

The orchestrator chose; the agent recommended the same. Benjamin delegated the choice while he is away (to about
2026-12-14).

## Question

`goals/take-back-agreement` closes with its fix not seen on the preview
([decision](2026-12-11-take-back-agreement-closes-not-seen-on-the-preview.md)). One question stays: does a deployed
Worker stop a request's handler when the person's connection drops, as workerd does on the Dev stack? What happens to
it now?

## Answer

It stays open, recorded in the goal's
[history](../../../goals/take-back-agreement/history/2026-12-11-not-seen-on-the-preview.md). No work is started.

## Rationale

The fix holds either way: the next read of the import finishes a take-back cut off between the model and D1. The
answer only says how often a person sees the "interrupted and has now finished" notice in production.

Rejected: a small exploration on a throwaway deployed Worker (a lane and a deploy for an answer that changes no
code); Benjamin looking on the next preview (his time, for the same answer).

## How to reverse

A new decision that starts the exploration or asks for the look on a preview.
