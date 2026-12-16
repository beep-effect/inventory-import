---
type: Decision
title: "The SecOps scripts move to the SecOps identity but are not run yet"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "Move only, run later"
  - "Move and run now"
recommended: "Move only, run later"
answer: "Move only, run later"
---

# The SecOps scripts move to the SecOps identity but are not run yet

## Question

After the SecOps scripts move from the deleted op-human route to the SecOps identity, should the agent also run them? The installer needs YubiKey touches on dankserver, and the bootstraps create real provider credentials.

## Answer

I chose to move them only; the agent recommended the same. The scripts change on a dankserver branch and are checked with DRY_RUN where they support it. Nothing runs against a provider or dankserver until I say so.

## How to reverse

Benjamin asks for the run, and watches for the YubiKey touches and provider prompts.
