---
type: Decision
title: "A passkey touch signs each decision"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Passkey touch per decision"
  - "Credential now, signature later"
  - "Human credential only"
recommended: "Passkey touch per decision"
answer: "Passkey touch per decision"
---

# A passkey touch signs each decision

I chose; the agent recommended the same.

## Question

How is an Accept, Reject or Withdraw proven to be my own act? Agents share my machine, shell and credentials, so an agent session could run the human CLI with my device grant and the domain would see a human.

## Answer

Each decision carries a WebAuthn assertion over the proposal's digest, the head it was reviewed against and the outcome. One touch signs one decision, never a batch. Goal 2 gets a small signing page. Whether the passkey plugin of `packages/access` can sign such a challenge is proven first, in goal 2.

## Rationale

It is the one control in the design an agent cannot produce, and it binds the decision to the bytes I read ([report 08](../research/08-a-divergent-run-on-six-frames.md), survivor 1). A human credential alone is a convention on this workstation: the last 200 commits on `main` have one author. A signature deferred until a second person joins leaves the pilot's accepted claims unprovable as mine.

## How to reverse

A new decision that accepts a credential check alone, for example if the passkey plugin cannot sign a per-decision challenge; decisions already signed keep their assertions.
