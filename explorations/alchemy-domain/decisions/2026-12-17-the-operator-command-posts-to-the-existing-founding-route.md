---
type: Decision
title: "The operator's found-organization command posts to the existing founding route"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#9
options:
  - "Typed command, existing route"
  - "Library toCli over RPC"
recommended: "Typed command, existing route"
answer: "Typed command, existing route"
---

Asked for ops-04, the operator's command line.

**Question:** The site already serves the operator's founding at `POST /api/model/access/admin`. It judges the operator
from the session cookie, then prepares the founding itself: derived ids, the founder's account and an idempotency key.
The library's `toCli(AccessAdminApi)` speaks the Api's RPC protocol straight to the model and would skip that
preparation. How does `admin found-organization` reach the app?

**Answer:** I chose a typed command over the existing route; the agent recommended the same. An `effect/cli` command
`admin found-organization` in `apps/inventory/cli` posts the route's own request schema, and the route also accepts the
OAuth bearer `/mcp` checks (decision `2026-12-17-outside-callers-use-the-mcp-oauth-bearer`) when it belongs to the
operator. The founding is prepared in one place. Members see no change, and nobody but the operator can found an
organization.
