---
type: Decision
title: "A browser offers Continue as the account still signed in"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Offer “Continue as Elena”"
  - "Open Elena’s account automatically"
recommended: "Offer “Continue as Elena”"
answer: "Offer “Continue as Elena”"
decides: goals/better-auth-plugins#6
governs:
  - packages/access/host/src/internal/browserAccounts.ts
---

# A browser offers Continue as the account still signed in

**Question.** Dana’s authenticator is reset while Dana is the active account on a shared browser. Elena still has a valid session there. What should that browser show when it next opens Inventory?

**Answer.** I chose Offer “Continue as Elena”. The agent recommended the same.

**Rationale.** Dana’s page closes and someone must choose Elena before her inventory appears. Elena keeps her session. Whoever is at the shared browser sees which account is still signed in and opens it on purpose, so nobody lands in Elena’s inventory believing they are Dana. The same holds whenever the active account’s session ends elsewhere. This follows [operator recovery signs the recovered member out everywhere](2026-12-05-operator-recovery-ends-the-members-sessions.md).

**Rejected.** Opening Elena’s account automatically would put Elena’s inventory in front of whoever had been working as Dana.

**Reversal.** A later decision can open the remaining account automatically, or sign the browser out of every account when the active one ends.
