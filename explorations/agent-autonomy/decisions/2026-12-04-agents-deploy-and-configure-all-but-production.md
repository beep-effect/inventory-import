---
type: Decision
title: "Agents deploy and change account settings themselves, except a production release"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "All but production release"
  - "Everything, production too"
  - "Settings yes, deploys ask"
recommended: "All but production release"
answer: "All but production release"
superseded_by:
  - "decisions/2026-12-24-no-deployments-until-further-notice#agents deploy staging, previews and the GitHub stack"
---

# Agents deploy and change account settings themselves, except a production release

## Question

Deploy approval appeared about 20 times in the inventory and account settings about 35 (Cloudflare Preview Access in
seven threads, the organization merge-queue setting over 2.5 days, the cache tokens over 3 days 20 hours). How much
of it may agents do themselves, now that the service account writes?

## Answer

Benjamin chose; the agent recommended the same. Agents deploy staging, previews and the GitHub stack, mint and
store tokens, and change Cloudflare and GitHub settings, through Alchemy or the API first and the web console only
where there is no API, each recorded in the plan of the goal. A production release and a production data export
still ask him.

## Rationale

These were procedural waits, not judgements. Production stays his because a bad release reaches real users.
Rejected: production too, and settings without deploys.

## How to reverse

A new decision that moves the line; `CLAUDE.md`, `docs/releasing.md` and `docs/operations.md` follow it.
