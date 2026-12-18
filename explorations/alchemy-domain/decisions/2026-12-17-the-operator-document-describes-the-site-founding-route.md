---
type: Decision
title: "The operator's HTTP document describes the site's founding route"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "Document the site route"
  - "toHttpApi over AccessAdminApi"
recommended: "Document the site route"
answer: "Document the site route"
---

Asked for ops-05, the operator's HTTP document.

**Question:** The inventory item proposed `toHttpApi(AccessAdminApi)` in the model's Worker: a second, outside way in
to found an organization, one that skips the site's founding preparation. The operator's command uses the site's
`POST /api/model/access/admin` (`2026-12-17-the-operator-command-posts-to-the-existing-founding-route`). What does the
document describe?

**Answer:** I chose to document the site route; the agent recommended the same. An OpenAPI document generated from the
route's own schemas (`Founding.contract.ts`) is served beside the `/api/v1` document. There is one way in, the one the
command uses. Members see no change.
