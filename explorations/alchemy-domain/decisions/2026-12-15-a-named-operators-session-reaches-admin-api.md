---
type: Decision
title: "A named operator's session reaches AdminApi until move 9"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Named-operator session"
  - "Binding only"
  - "Local only until Move 9"
recommended: "Named-operator session"
answer: "Named-operator session"
---

Asked before move 6 (people) began.

**Question:** `FoundOrganization` is served only on `AdminApi`, for the operator (decision 21a). The model's Worker
serves a member segment and a server segment only a binding reaches, and the operator's CLI is move 9. How does the
operator reach `AdminApi` until then?

**Answer:** I chose a named operator's session; the agent recommended the same. The site forwards an admin segment only
for a signed-in session whose email is in `AUTH_OPERATOR_EMAILS`. The command that founds and seeds signs in as that
operator. Move 9's CLI reuses the route.

**Why:**
- It works on preview and staging now, so the people screens can move to the model there.
- Rejected, binding only: one more endpoint on the site to keep and later remove.
- Rejected, local only until move 9: deployed stages would found no organization until then.
