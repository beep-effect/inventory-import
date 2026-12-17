---
type: Decision
title: "An operator's session as a person shows a banner with Stop"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Banner and Stop only"
  - "Operators page plus banner"
  - "Nothing for operators"
recommended: "Banner and Stop only"
answer: "Banner and Stop only"
---

**Decision:** operators may ban, end sessions and sign in as a person, and a session an operator opens is marked ([decision](2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md)). No screen shows the mark and the browser's session does not carry it. What does the auth-screens goal build for operators?

**Answer:** I chose "Banner and Stop only"; the agent recommended the same.

- While an operator is signed in as someone, every page shows a banner saying so, with a Stop button that ends it.
- The session the browser reads carries the operator's mark.
- No operators page in this goal; operators keep the API and the command line.

**Why:**
- The person behind the screen always knows it is not their own session.
- Rejected, an operators page: founding an organization is already the operator's command line, and the other acts are rare.
- Rejected, nothing: the decision's mark would stay invisible.

**Reverse:** a new decision.
