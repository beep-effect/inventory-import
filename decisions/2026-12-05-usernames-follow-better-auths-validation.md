---
type: Decision
title: "Usernames follow Better Auth's validation"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Use Better Auth's rules"
  - "Use letters and digits only"
recommended: "Use Better Auth's rules"
answer: "Use Better Auth's rules"
decides: goals/better-auth-plugins#6
---

# Usernames follow Better Auth's validation

**Question.** Which usernames should Inventory accept?

**Answer.** Benjamin chose the rules from Better Auth 1.7.29. A username contains 3–30 ASCII letters, digits, underscores or periods. Sign-in and uniqueness ignore case, so a claim for `Dana` prevents another account from claiming `dana`.

**Rationale.** The account setting and sign-in route can use the same normalization and validation as the installed username plugin. The [member's username claim](2026-12-05-members-claim-their-own-sign-in-usernames.md) leaves the attribution name intact.

**Reversal.** A different alphabet, length or comparison would require a decision covering existing claims.
