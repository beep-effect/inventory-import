---
type: Decision
title: "Firecrawl reaches a preview by a service token"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Preview service token"
  - "One preview without Access"
  - "Crawlee now"
  - "Leave it open"
recommended: "Preview service token"
answer: "Preview service token"
decides: goals/app-mapping-tools#12
---

# Firecrawl reaches a preview by a service token

I chose; the agent recommended the same.

## Question

Trial 6 could not run Firecrawl: every preview deploy of the own app is behind Cloudflare Access for named emails
only, with no service token. How does Firecrawl reach a preview, so that steps 12 and 14 can close?

## Answer

A Cloudflare Access service token for the trial. In my words to the orchestrator: minting the token and changing
non-production console settings are the agent's to do; the API (or Alchemy) first; the token's Access policy scoped
to the preview application only, never production or staging; the token stored in 1Password straight from its
source (on stdin, never in an argument, never printed); passed to Firecrawl only through `op run` as headers for the
trial; then the token revoked and the policy rule removed, and the mint, the scope and the revocation recorded with
their times and no values in trial 6's record and the goal's history note. If the API refuses and only a browser
console with a passkey or a device approval would do it, the agent stops and hands that screen back.

## What is given up

For the trial's length Firecrawl's hosted service holds a credential that opens one preview, whose data is test
data.

## How to reverse

Revoke the token; a new decision for another route.
