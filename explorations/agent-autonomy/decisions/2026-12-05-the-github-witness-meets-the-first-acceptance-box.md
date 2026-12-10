---
type: Decision
title: "The step-2 GitHub witness meets agent sign-in's first acceptance box"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-sign-in
options:
  - "Count the witness as met"
  - "Add a TOTP and rerun"
  - "Register an agent passkey"
recommended: "Count the witness as met"
answer: "Count the witness as met"
---

# The step-2 GitHub witness meets agent sign-in's first acceptance box

## Question

The first acceptance box of [agent sign-in](../../../goals/agent-sign-in/SPEC.md) reads "A fresh agent Chrome profile
reaches GitHub confirm access and then the requested screen using the password and one-time code." The
[step-2 witness](../../../goals/agent-sign-in/history/2026-12-05-step-2-witness.md) went differently: sign-in took
one GitHub Mobile approval from Benjamin, then Confirm access took the password alone and opened the requested token
form. No one-time code was used, because the `kriegcloud` login item holds none. How is the box settled?

## Answer

I chose to count the witness as met; the agent recommended the same. The box's point is that the agent profile gets
through Confirm access to the requested screen on its own, and it did, with the password from 1Password. The GitHub
Mobile sign-in and the password-only Confirm access stay written down in the step-2 note and the skill.

## How to reverse

Add an authenticator-app secret to the GitHub owner item, which replaces the authenticator app on Benjamin's phone,
and rerun the witness with the password and one-time code. Or register an agent-owned passkey on the account by the
route step 4 proved.
