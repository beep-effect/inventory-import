---
type: Decision
title: "A claimed invitation founds its workspace by a server authority"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Server founds at claim"
  - "Operator founds each one"
  - "Pre-provision with placeholder"
  - "Leave it to that thread"
recommended: "Server founds at claim"
answer: "Server founds at claim"
---

# A claimed invitation founds its workspace by a server authority

## Question

For the isolated demo workspace per invitation, planned for a release after v0.8.0: when a reviewer claims an
invitation, how is their organization founded on the access model? Only a
[named operator's session](2026-12-15-a-named-operators-session-reaches-admin-api.md) can send `FoundOrganization`
today, and the founder must be an existing account.

## Answer

The server founds it at the claim. A server authority for `FoundOrganization` is added, used only when an invitation
is claimed: the reviewer is the first admin, and the invitation's id is the idempotency key, so a resent claim founds
nothing twice. No operator acts for each reviewer, and the reviewer lands in their own empty workspace at once.

The operator's route stays as it is. An operator founding each workspace was not chosen, because each reviewer would
wait for a person. Founding ahead of time under a placeholder admin was not chosen, because it invents an admin that
is not a person and needs a hand-over the model does not have.

## What it does not decide

How an invitation is made, how the reviewer first signs in, and what the workspace holds when it opens. The build
belongs to the demo workspace work, not to `goals/alchemy-domain-uptake`.
