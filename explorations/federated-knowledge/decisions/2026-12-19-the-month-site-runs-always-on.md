---
type: Decision
title: "The month's local site runs always on, as a user service"
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-app#1
options:
  - "Always on"
  - "Only when needed"
recommended: "Always on"
answer: "Always on"
---

# The month's local site runs always on, as a user service

I chose; the agent recommended the same.

## Question

The month's site is a local dev stack of about 1.6 GiB. Its data stays in a dedicated checkout for the whole month
either way. Does it run all the time, or only when an agent proposes or Benjamin signs?

## Answer

Always on: a systemd user service on DankStation starts it at login and restarts it after a crash.

## Consequences

- An agent can propose at any time; a proposal is never refused "Not sent: no connection." because the site is down.
- The stack holds about 1.6 GiB of memory for the month.
- The service and the checkout it runs from are recorded in `goals/knowledge-app/history/`.

## How to reverse

A new decision to run the site on demand; stopping the service keeps the store.
