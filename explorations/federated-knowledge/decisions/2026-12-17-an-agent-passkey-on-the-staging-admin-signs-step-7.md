---
type: Decision
title: "An agent passkey on the staging admin signs the staging run"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#7
options:
  - "Agent passkey on Dana"
  - "You touch your own key"
  - "Both: agent first, you later"
recommended: "Agent passkey on Dana"
answer: "Agent passkey on Dana"
---

# An agent passkey on the staging admin signs the staging run

## Question

The staging run of `goals/knowledge-surfaces` runs T-17 and one real goal step end to end, and each ruling is signed
with a passkey on the signing page. Who signs them on staging?

## Answer

I chose an agent-owned virtual passkey on the seeded staging admin Dana Whitfield of `org_prairie`; the agent
recommended the same. The agent registers it on that test account, keeps its key in 1Password and signs both rulings
in its hidden browser. Only seeded staging test data is touched, and production is unaffected.

## Options not taken

- I touch my own key: proves my real authenticator, but the step waits on me and my account must be an
  `org_prairie` admin on staging.
- Both, the agent first and my key later: the run closes on the agent's passkey and my touch is extra proof.
