---
type: Decision
title: "A lost second factor is recovery codes, then an operator"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Codes, then an operator"
  - "Codes, or an email code"
  - "Recovery codes only"
recommended: "Codes, then an operator"
answer: "Codes, then an operator"
decides: goals/better-auth-plugins#6
---

# A lost second factor is recovery codes, then an operator

**Question.** A person turned on an authenticator app as a second factor and no longer has it. How do they get back in?

**Answer.** I chose Codes, then an operator. The agent recommended the same.

**Rationale.** Ten single-use recovery codes are shown at enrolment. Without them, a named Inventory operator removes the factor after checking who is asking, and Activity records it. An organization admin cannot remove it, because the account may belong to other organizations too. The second factor stays each person's own choice.

**Reversal.** A later decision can add an email code as a way back, or let an organization require the factor of its members.
