---
type: Decision
title: "A defined role is granted only on its own base"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse until it matches"
  - "Grant sets the base"
recommended: "Refuse until it matches"
answer: "Refuse until it matches"
decides: goals/better-auth-plugins#11
---

# A defined role is granted only on its own base

**Question.** What happens when an admin grants a defined role whose base differs from the member's stored role?

**Answer.** I chose Refuse until it matches. The agent recommended the same.

**Rationale.** The grant is refused, and the refusal says to change the person's role to the base first. A grant never silently changes what someone may do on items and imports.

**Reversal.** A later decision can let a grant set the stored role to the base, with the usual role-changed line.
