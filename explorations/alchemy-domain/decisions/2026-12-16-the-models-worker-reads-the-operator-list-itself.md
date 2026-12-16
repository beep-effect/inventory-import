---
type: Decision
title: "The model's Worker reads the operator list itself"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - apps/model/src/Bindings.rules.ts
  - packages/access/host/src/SessionLookup.adapter.ts
  - packages/infra/src/internal/authIntegration.ts
  - packages/infra/src/Inventory.stack.ts
options:
  - "Bind the operator list to it"
  - "The model trusts the site"
recommended: "Bind the operator list to it"
answer: "Bind the operator list to it"
---

Asked as move 6's founding slice was designed.

**Question:** The site forwards the admin segment only for a session whose email is in `AUTH_OPERATOR_EMAILS`
([a named operator's session reaches AdminApi](2026-12-15-a-named-operators-session-reaches-admin-api.md)). The
model's Worker has no such list, so it cannot say a sender is a named operator: not for the founding, and not to
refuse an operator's member acts (`OperatorNotPermitted`). How does the model's Worker know a named operator?

**Answer:** I chose to bind the operator list to the model's Worker; the agent recommended the same.

- `AUTH_OPERATOR_EMAILS` is bound to the model's Worker as it is to the site's, and `SessionLookup` gains
  `operatorOf`. One rule decides on both Workers.
- The stack test that keeps the list off the model's Worker is reversed in the pull request that binds it.

**Why:**
- The model refuses an operator's member acts itself, whoever forwards the request.
- Rejected, the model trusts the site: no binding, and the Worker has no public address, but the model would take the
  site's word and `OperatorNotPermitted` would stay the site's alone.
