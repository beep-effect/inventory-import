---
type: Decision
title: "A key lasts up to a year, or until revoked"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the plugin's range"
  - "Fixed expiry"
  - "Until revoked only"
recommended: "Keep the plugin's range"
answer: "Keep the plugin's range"
decides: goals/better-auth-plugins#17
---

# A key lasts up to a year, or until revoked

**Question.** How long does a key last?

**Answer.** I chose Keep the plugin's range. The agent recommended the same.

**Rationale.** A key has no expiry unless its issuer sets one between 1 and 365 days. A key past its expiry is refused, and revocation ends a key at once.

**Reversal.** A later decision can set one fixed lifetime for every key.
