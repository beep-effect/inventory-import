---
type: Decision
title: "GET /items leaves when the Items page is a query"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Make it a query, remove it"
  - "Keep the endpoint beside the query"
recommended: "Make it a query, remove it"
answer: "Make it a query, remove it"
decides: goals/alchemy-domain-uptake#4
---

# GET /items leaves when the Items page is a query

**Question.** Once the Items page is a model query (catalog-34), what happens to the site's `GET /items`? The inventory
named its deletion as mine. Eight test files read it today.

**Answer.** I chose; the agent recommended the same. The page and the tests read the model's query, and the endpoint
is removed in the same change: one read to keep right.

**Rejected.** Keeping the endpoint beside the query leaves two reads to keep in step.
