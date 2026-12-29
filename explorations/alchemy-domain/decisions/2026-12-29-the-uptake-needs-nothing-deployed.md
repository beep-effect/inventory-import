---
type: Decision
title: "The Alchemy uptake needs nothing deployed"
date: 2026-12-29
state: answered
chose: benjamin
asked: chat
decides: goals/alchemy-domain-uptake
options:
  - "Remove the hosted requirements"
  - "Keep the hosted requirements open"
recommended: "Remove the hosted requirements"
answer: "I want requirements around 'hosted' (assuming this means deployed) removed. I don't want anything deployed."
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-22-hosted-import-checks-wait-for-deployments"
---

# The Alchemy uptake needs nothing deployed

## Question

What happens to the requirements of [alchemy-domain-uptake](../../../goals/alchemy-domain-uptake/SPEC.md) that need
something deployed?

## Answer

Benjamin wrote about this goal in chat on 2026-12-29:

> I want requirements around 'hosted' (assuming this means deployed) removed. I don't want anything deployed.

No options were put to him. An agent wrote the two labels and the recommendation above afterwards, for the record.

## What follows

- No item of the goal needs a stage, a preview or a deployment to be done.
- The [December 22 decision](2026-12-22-hosted-import-checks-wait-for-deployments.md) kept web-14, catalog-43, host-25
  and web-35 open until deployments resumed. That wait ends.
- [No deployments until further notice](../../../decisions/2026-12-24-no-deployments-until-further-notice.md) stands.

## Reversing it

A new answered decision that asks for a hosted check of a named item.
