---
type: Decision
title: "An agent path through the previews' Access gate waits for Benjamin"
date: 2026-12-11
state: superseded
chose: orchestrator
asked: delegated
options:
  - "Yes, as a new goal"
  - "No, keep email only"
  - "Decide later"
recommended: "Yes, as a new goal"
answer: "Decide later"
superseded_by:
  - "explorations/verification-ladder/decisions/2026-12-13-agents-get-a-service-token-path-through-preview-access"
---

# An agent path through the previews' Access gate waits for Benjamin

The orchestrator chose against the recommendation, under Benjamin's delegation while he is away (to about
2026-12-14).

## Question

Every preview sits behind Cloudflare Access: an email of the `preview` list and a one-time code sent to it
(`docs/operations.md`, "Who may open a preview"). No agent can pass it, so a step whose proof says "on the preview"
cannot be checked by an agent. Should agents get a way through, a service-token policy beside the email policy on each
preview's Access application, as a goal of its own?

## Answer

Decide later. The follow-up stays a line in the goal's
[history](../../../goals/take-back-agreement/history/2026-12-11-not-seen-on-the-preview.md); nothing is queued.

## Rationale

A credential that passes every preview's email gate changes the security of all previews. It is not urgent, and
Benjamin is back around 2026-12-14, so it is left for him rather than started as a goal on a delegated call. The
recommendation, a new goal now, weighed agents proving changes on a preview above that.

Rejected: a new goal now (a change to every preview's gate on a delegated call); email only for good (closes a
question that is his).

## How to reverse

A decision of Benjamin's that seeds the goal or settles on email only.
