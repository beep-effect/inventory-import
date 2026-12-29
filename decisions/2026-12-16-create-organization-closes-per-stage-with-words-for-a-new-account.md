---
type: Decision
title: "Create-organization closes per stage, with words for a new account"
date: 2026-12-16
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Per stage, with words"
  - "Everywhere, with words"
  - "Everywhere, screens as they are"
recommended: "Per stage, with words"
answer: "Per stage, with words"
superseded_by:
  - "decisions/2026-12-29-only-an-operator-founds-an-organization-everywhere"
---

**Decision:** once only an operator founds an organization, Better Auth's create-organization route must close. When
does it close, and what does a new account see? It touches every person who signs up from the sign-up list; for
example, a named email signs up today and is asked to create "Acme Supply". Production has no operator until move 9.

**Answer:** I chose that it closes per stage, with words; the agent recommended the same.

- The route closes on a stage in the pull request that lets an operator found there.
- The create screen is replaced with "An operator or an admin adds you to an organization".
- Production keeps create-organization until I release the people model.
- No stored organization changes.

**Why:**
- Nobody meets a dead screen: on each stage either the person can create, or the screen says who adds them.
- Rejected, closing it everywhere with the same words: a production sign-up could get no organization until move 9.
- Rejected, closing it everywhere and leaving the screens: a new account presses Create and meets a refusal it cannot
  act on.
