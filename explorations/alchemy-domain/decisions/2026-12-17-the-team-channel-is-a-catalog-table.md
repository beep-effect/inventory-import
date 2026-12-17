---
type: Decision
title: "The team channel is stored in a table of the catalog's own"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "Catalog table"
  - "Column on organization"
recommended: "Catalog table"
answer: "Catalog table"
---

Asked as catalog-46 slice 2 began: decision 53 left where an organization's channel is held unnamed.

**Answer:** I chose a new D1 table the catalog owns, one row per organization holding the channel id, who set it and
when; the agent recommended the same. The catalog's notice reads its own table, and clearing the channel deletes the
row.

Rejected: a column on the sign-in library's organization table, which would have the catalog read the access context's
table.
