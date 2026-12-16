---
type: Decision
title: "The gate's token is copied into sec-remediator"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "Copy it to sec-remediator"
  - "Copy it to sec-observer"
  - "Copy it to BEEP_SECRETS"
  - "Keep it in your vault"
recommended: "Copy it to sec-remediator"
answer: "Copy it to sec-remediator"
---

# The gate's token is copied into sec-remediator

## Question

dankserver's `bootstrap-security-ops-app.py` needs "Service Account Auth Token: sec-gate-dankserver", which sat in
Benjamin's personal vault, out of the SecOps identity's sight. Where does a copy go?

## Answer

I chose sec-remediator; the agent recommended the same. It sits beside the observer's token, which is also copied
there ([decision](2026-12-05-the-observer-token-is-copied-to-sec-remediator.md)). The read-only observer cannot read
either one, and the gate can read only its own token, which it already holds. The script's default token vault is
sec-remediator.

## How to reverse

Copy it to BEEP_SECRETS, where the gate cannot read it but the workstation agent account can, or keep it in the
personal vault and run the script's later steps by hand.
