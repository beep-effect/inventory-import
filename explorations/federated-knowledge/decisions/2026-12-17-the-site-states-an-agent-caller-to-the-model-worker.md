---
type: Decision
title: "The site states an agent caller to the model Worker in a header"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#4
options:
  - "Site states caller in a header"
  - "Site signs caller, shared secret"
  - "People only for now"
recommended: "Site states caller in a header"
answer: "Site states caller in a header"
governs:
  - apps/inventory/src/server/Knowledge.layer.ts
  - apps/model/src/Session.layer.ts
---

# The site states an agent caller to the model Worker in a header

## Question

The knowledge routes check an agent's token (`knowledge:propose`, `knowledge:read`) on the site Worker. The model
Worker builds its knowledge session only from a person's session cookie, so it cannot tell which agent is calling.
How does an agent's identity reach the model Worker's knowledge session?

## Answer

Site states caller in a header. I chose; the agent recommended the same. The site Worker writes the caller it has
checked into a header on its own service binding to the model Worker. It removes that header from every request it
forwards, so only the site can set it. This needs no new secret and no change to the stack, and only the site can
reach the binding.

- **Rejected: Site signs caller, shared secret.** It would still protect the session if the binding were ever
  exposed, but it needs a new secret binding in `Inventory.stack.ts`, which is held until the v0.9.0 release clears.
- **Rejected: People only for now.** Step 5's CLI and MCP tools could not act as agents.

## How to reverse

Record a new decision. The header becomes a signed header, and the model Worker's knowledge session checks the
signature.
