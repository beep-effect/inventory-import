---
type: Decision
title: "The month's rulings are signed on the local organization admin's account"
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-app#1
options:
  - "Dana's local admin"
  - "My own account first"
recommended: "Dana's local admin"
answer: "Dana's local admin"
---

# The month's rulings are signed on the local organization admin's account

I chose; the agent recommended the same.

## Question

The month's local site has sign-up closed and sends no email, so Benjamin cannot make his own account on it. Which
account does his YubiKey passkey go on: the seeded admin of `org_prairie` (Dana Whitfield, a test account), or his own
account, which an agent would first have to make a way to create?

## Answer

Dana's local admin account. Benjamin's own passkey is registered on it, and he signs each ruling with that key.

## Consequences

- The month starts at once; no code is written to create an account first.
- Each ruling records Dana's member id and the id of Benjamin's passkey. The month's measures count those rulings as
  his.
- Agents get their grants through the device flow approved in the same account.

## How to reverse

A new decision that gives Benjamin his own account on the local site; the rulings made before it keep Dana's member
id.
