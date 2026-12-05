---
type: Decision
title: "Operators are a named list and may sign in as a person"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Named list, no impersonation"
  - "Named list, with impersonation"
  - "Full account administration"
recommended: "Named list, no impersonation"
answer: "Named list, with impersonation"
decides: goals/better-auth-plugins#12
---

# Operators are a named list and may sign in as a person

**Question.** Better Auth's Admin plugin adds account-wide operators, separate from an organization's admin. Who is an operator and what may they do?

**Answer.** I chose Named list, with impersonation. The agent recommended the named list without impersonation.

**Rationale.** Operators are the accounts named by email in a stage setting, as `SIGN_UP` is. They may remove a second factor, end a person's sessions and ban or unban an account, each recorded in Activity. They may also sign in as a person for support, for at most an hour. That session is marked, and every Activity line written in it names the operator beside the person. They cannot change memberships or set a password, and an organization's admin is never an operator by that role.

**Reversal.** A later decision can remove impersonation, or widen operators to passwords, addresses and deletion with a rule for the audit lines that point at an account.
