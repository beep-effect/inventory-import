---
type: Decision
title: "The observer's token is copied into sec-remediator for the installer"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "You copy it to sec-remediator"
  - "You copy it to BEEP_SECRETS"
  - "Leave the installer as is"
recommended: "You copy it to sec-remediator"
answer: "You copy it to sec-remediator"
---

# The observer's token is copied into sec-remediator for the installer

## Question

dankserver's observer-token installer reads "Service Account Auth Token: sec-observer-dankserver", which exists only in the Employee vault, which no service account can see. Where does the installer read it from?

## Answer

I chose sec-remediator; the agent recommended the same. I copy the item there. The SecOps identity can read it there and the observer itself cannot, so the observer never reads its own token. The Employee copy stays mine to keep or delete.

## How to reverse

Copy it to BEEP_SECRETS instead, or keep the installer as a script Benjamin runs himself.
