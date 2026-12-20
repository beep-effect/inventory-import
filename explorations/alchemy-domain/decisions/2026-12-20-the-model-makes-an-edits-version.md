---
type: Decision
title: "The model makes the version an edit writes, from its command id"
date: 2026-12-20
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Model derives it"
  - "Browser sends, model checks"
recommended: "Model derives it"
answer: "Model derives it"
---

Asked when move 4's edit delivery (slice 4) was designed, for catalog-31, once browsers send `EditItem` themselves
([the Items page sends EditItem itself](2026-12-18-the-items-page-sends-edititem-itself.md)).

**Question:** the server's bridge chose the version an edit writes (`edit/<id>/<revision>`), and `EditItem` stores the
version it is sent. Take-back tells an item an import made by that import's version. Who sets an edit's version once a
browser sends the command?

**Answer:** I chose that the model derives it; the agent recommended the same. The model makes the edit's version from
the command id, an `edit/…` version no import can make, and answers it in the command's reply.

**Why:** a browser can then never send a version equal to an import's, and take-back keeps telling an edited item from
an imported one. Rejected: the browser sending the version with the model checking its format, more rules to check
and the browser still choosing the value.
