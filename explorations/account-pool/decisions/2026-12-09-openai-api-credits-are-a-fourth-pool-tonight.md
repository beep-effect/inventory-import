---
type: Decision
title: "The OpenAI API credits are a fourth pool, added tonight"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Claim now, wire in after the trip"
  - "Claim and add tonight as a fourth pool"
  - "Leave them out"
recommended: "Claim now, wire in after the trip"
answer: "Claim and add tonight as a fourth pool"
decides: goals/account-pool
---

Question: each Pro $500 plan comes with $500 of API credits a month for one linked API organization, $1,000 across
my two plans ([research 02](../research/02-vendor-docs-and-similar-projects.md)). They do not cover Codex through
an API key, so they need another harness. What is done with them?

Answer: I chose to claim them and add them tonight as a fourth pool, against the recommendation. "Then we should
setup the same thing as we do for claude credits."

I claim the benefit for each plan in ChatGPT's billing settings and make an API key for each organization. Each
becomes an instance running Grok Build on the OpenAI API through the Local ACP command route the Console credits
use, last in the order: Claude plans, Console credits, ChatGPT plans, OpenAI credits.

Rationale: the agent recommended claiming now and wiring them in after the trip, since the harness and model
pairing is untried and the evening has no slack. $1,000 a month unused is the larger cost, and the route is the one
that answered for the Console credits tonight. Accepted: two more things to prove before noon; if Grok Build does
not answer on the OpenAI API, the two instances stay out of the order and the goal says so.

Reverse: remove the pool from the manifest and enroll again.
