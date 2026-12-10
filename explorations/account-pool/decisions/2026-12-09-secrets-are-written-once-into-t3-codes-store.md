---
type: Decision
title: "Tokens and keys are written once into T3 Code's own secret store"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Written once into T3 Code's own secret store"
  - "1Password references resolved at launch"
recommended: "Written once into T3 Code's own secret store"
answer: "Written once into T3 Code's own secret store"
---

Question: how do the tokens and keys reach a machine's T3 Code, with no 1Password approval while I am away?

Answer: I chose written once into T3 Code's own secret store. The agent recommended the same.

The enroll command reads each value from 1Password on DankStation and sends it over SSH on standard input into the
machine's settings. T3 Code moves it into `~/.t3/userdata/secrets`.

Rationale: nothing at run time depends on 1Password, its hourly quota or a vault a worker cannot read. A reference
resolved at launch rotates in one place, and stops every new session when 1Password does not answer. Accepted:
rotating a token means enrolling again.

Reverse: write the instance's environment entry as a secret reference.
