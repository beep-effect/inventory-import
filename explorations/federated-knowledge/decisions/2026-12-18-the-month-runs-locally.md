---
type: Decision
title: "The month runs locally, on no deployed infrastructure"
date: 2026-12-18
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-app
options:
  - "Staging, starting now"
  - "Production, after a release"
recommended: "Staging, starting now"
answer: "No deployed, infrastructure. This is now just a hobby project. We're gonna do locally, until it becomes something real. We spun down all cloud flare. Resources already"
---

# The month runs locally, on no deployed infrastructure

I chose against the recommendation.

## Question

The month of real use before goal 3 needs a running knowledge site that the CLI reaches. Staging served goal 2's
run; production waited on a release. Where does the month run?

## Answer

Locally. In Benjamin's words: "No deployed, infrastructure. This is now just a hobby project. We're gonna do
locally, until it becomes something real. We spun down all cloud flare. Resources already".

## Consequences

- The month's proposals, rulings and measures live in a local site's store on DankStation, and that store is kept
  for the whole month.
- Goal 3's screens are verified in a local browser, not on staging, and goal 3 deploys nothing.
- Goal 2's staging run ([history](../../../goals/knowledge-surfaces/history/2026-12-18-step-7-staging-run.md)) stays
  the record of what ran on staging before it was spun down.

## How to reverse

A new decision that puts the knowledge site on deployed infrastructure.
