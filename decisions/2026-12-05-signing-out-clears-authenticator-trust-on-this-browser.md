---
type: Decision
title: "Signing out clears authenticator trust on this browser"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Clear trust on sign-out"
  - "Keep trust after sign-out"
recommended: "Clear trust on sign-out"
answer: "Clear trust on sign-out"
decides: goals/better-auth-plugins#6
---

# Signing out clears authenticator trust on this browser

**Question.** If I choose “Trust this browser” after entering an authenticator code, what happens when I sign out of all accounts on this browser?

**Answer.** I chose to clear trust on sign-out. The next sign-in on that browser asks for the authenticator again. Other browsers keep their own trust. The agent recommended the same.

**Rationale.** A member leaving a shared workstation can use one sign-out action to end its sessions and withdraw its remembered authenticator approval.
