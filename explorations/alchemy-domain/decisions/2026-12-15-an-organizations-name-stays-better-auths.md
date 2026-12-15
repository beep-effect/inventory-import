---
type: Decision
title: "An organization's name stays Better Auth's"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Better Auth keeps it"
  - "A RenameOrganization decision"
recommended: "Better Auth keeps it"
answer: "Better Auth keeps it"
---

Asked as move 6 (people) began.

**Question:** Once `Organization` is a record, where does an organization's name live?

**Answer:** I chose that Better Auth keeps it; the agent recommended the same. The model takes the name only at founding
and nothing in the model reads it afterwards. A rename stays Better Auth's `/organization/update`, open as today.

**Why:**
- A rename works exactly as it does now, and no rule of the model reads a name.
- Rejected, a `RenameOrganization` decision: renames would gain a history, but the settings screen would move to the
  model's client for it.
