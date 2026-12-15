---
type: Decision
title: "Apply defaults only to unpinned launches"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Apply to unpinned inventory-import launches. Honor explicit pins and binding harness rules, flag conflicts, and never switch for poor results or ordinary errors"
  - "Require the new ladder for every local launch unless Benjamin explicitly overrides it. Block and report conflicting harness rules"
recommended: "Apply to unpinned inventory-import launches. Honor explicit pins and binding harness rules, flag conflicts, and never switch for poor results or ordinary errors"
answer: "Apply to unpinned inventory-import launches. Honor explicit pins and binding harness rules, flag conflicts, and never switch for poor results or ordinary errors"
decides: goals/agent-routing
---

# Apply defaults only to unpinned launches

## Question

How should the launch policy treat explicit instructions and failures?

## Answer

Honor explicit pins and binding harness rules. Report conflicts, including a binding workstation Sol rule that prevents Astra. Never switch models to retry a poor result or an ordinary execution error.

## Rationale

Overriding a harness rule could silently change authorization. An incorrect answer or a failing test supplies no evidence of a usage limit.

## How to reverse

Amend the controlling rule at its owner and record a new precedence decision.
