---
type: Decision
title: "The add of a person stays a handler on the site"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Yes, it stays"
  - "Move it into the model"
recommended: "Yes, it stays"
answer: "Yes, it stays"
---

Asked as move 6 (people) began.

**Question:** Adding a person needs an account looked up by email, which only the site's server can do, and `AddMember` is
server-only (`access-07`). Decision 31's list of the HTTP handlers that stay does not name the add. Does `POST /people`
stay as a site handler that looks the account up and sends `AddMember` through the binding?

**Answer:** I chose that it stays; the agent recommended the same. `POST /people` is added to decision 31's list. The
endpoints that change a role and remove a person still go.

**Why:**
- The browser adds a person as it does today, and the model's Worker reads no account table.
- Rejected, move it into the model: the lookup would become a handler in the model's Worker, which would then read
  the account table.
