---
type: Decision
title: "Benjamin confirms: of two admins adding one account at once, the first is taken and the second is told who holds it"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "First taken, second told"
  - "Second is the same add"
recommended: "First taken, second told"
answer: "First taken, second told"
confirms:
  - "explorations/alchemy-domain/decisions/2026-12-15-two-admins-adding-one-account-settle-on-the-first"
decides: goals/alchemy-domain-uptake#6
---

# Benjamin confirms: of two admins adding one account at once, the first is taken and the second is told who holds it

## Question

The orchestrator chose on 2026-12-15, on Benjamin's behalf, what the second add gets when
[two admins add one account at once](2026-12-15-two-admins-adding-one-account-settle-on-the-first.md). On 2026-12-16
Benjamin was shown that choice in a dialog and asked whether he confirms it: the first add is taken, and the second is
refused with the name of the member who holds the account.

## Answer

First taken, second told. Benjamin chose it, as the agent recommended. The choice is his now, and the behaviour built
in `AddingMember` stands.

## Rejected

Treating the second press as the same add. It would apply a press from a screen that was behind without a word, and
the person could join under a role the second admin never saw chosen.

## What it changes for the person

Nothing new. An admin whose add comes second is told who holds the account, and the person joins once.
