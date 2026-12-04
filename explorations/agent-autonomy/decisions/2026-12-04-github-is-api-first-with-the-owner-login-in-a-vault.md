---
type: Decision
title: "On GitHub agents use the API first, and the owner login in a vault for the web-only steps"
date: 2026-12-04
state: answered
chose: benjamin
asked: chat
options:
  - "API first, owner login in vault"
  - "API only, web steps stay yours"
  - "Separate machine account"
recommended: "API first, owner login in vault"
answer: "API first, owner login in vault"
---

# On GitHub agents use the API first, and the owner login in a vault for the web-only steps

## Question

Which identity do agents use in GitHub's web interface, given that `gh` already holds `admin:org`, `repo` and
`workflow` and the owner login (kriegcloud) was in no vault the service account reads?

## Answer

Benjamin chose; the agent recommended the same. Agents do everything the API covers with `gh` and a GitHub App. For
the steps GitHub offers only in the browser (creating a personal access token, registering or installing an App,
approving an App's new permissions) they sign in as kriegcloud with the password and one-time code, which Benjamin
moves into a vault the service account reads.

## Rationale

It removes him from the web-only steps too. The cost he accepts: an agent then holds owner access to the account.
Rejected: the web-only steps staying his (safest, keeps the bottleneck) and a separate machine account (it cannot
create tokens for kriegcloud).

## How to reverse

Move the login item out of the agents' vaults and record a new decision; the web-only steps then return to him.
