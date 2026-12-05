---
type: Decision
title: "A passkey is bound to its stage's exact host"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Each stage's exact host"
  - "The whole of beep-effect.com"
recommended: "Each stage's exact host"
answer: "Each stage's exact host"
decides: goals/better-auth-plugins#8
---

# A passkey is bound to its stage's exact host

**Question.** A passkey's relying-party identifier cannot change without every person enrolling again. Which identifier does each stage use?

**Answer.** Benjamin chose Each stage's exact host, as recommended.

**Rationale.** Production's passkeys are bound to `inventory.beep-effect.com` and work nowhere else. Each other stage binds to its own hostname. A passkey made on staging or a preview can never open production, and no other site under `beep-effect.com` can ask for Inventory's passkeys.

**Reversal.** Moving production to another hostname means a credential transition: every person enrols again.
