---
type: Decision
title: "The deployed-Workers question stays open"
date: 2026-12-13
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it open"
  - "A small exploration"
  - "I'll look on a preview"
recommended: "Leave it open"
answer: "Leave it open"
confirms:
  - "explorations/verification-ladder/decisions/2026-12-11-whether-deployed-workers-cancel-a-dropped-handler-stays-open"
---

# The deployed-Workers question stays open

I chose; the agent recommended the same. It confirms the orchestrator's delegated choice of 2026-12-11.

## Question

Do I want to know whether a deployed Worker stops a request's work when the person's connection drops, as workerd
does on the Dev stack? The take-back fix holds either way; the answer only says how often a person sees the
"interrupted and has now finished" notice in production.

## Answer

Leave it open. No work is started; it stays an open question in `goals/take-back-agreement`'s history.

## Rationale

It changes no code and no words a person is shown.

## How to reverse

A new decision that starts an exploration of it, or asks for a look on a preview.
