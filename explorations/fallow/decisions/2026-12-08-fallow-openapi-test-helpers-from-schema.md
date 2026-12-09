---
type: Decision
title: "The OpenAPI test helpers are exported once, as test support from @beep/schema"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Export from @beep/schema"
  - "Keep three copies"
  - "New testing package"
recommended: "Export from @beep/schema"
answer: "Export from @beep/schema"
decides: "goals/fallow-burndown#5"
---

# The OpenAPI test helpers are exported once, as test support from @beep/schema

Question: the helpers `descriptionOf` and `at` are copied word for word in three tests, `AccessOpenApi.test` (the
access contract), `CatalogOpenApi.test` (the catalog contract) and `Wire.openapi.test` (`@beep/schema`). The
similar-code gate needs each copy consolidated or recorded as reviewed.

Answer: export them once as test support from `@beep/schema`, and have the three tests import that copy. Both
contract packages already depend on `@beep/schema`, so no dependency is added. Benjamin chose this; the agent
recommended the same.

Rejected: keeping three copies with an intentional-duplication verdict each, which leaves the same helper to drift in
three places; and a new shared testing package, more structure than two small helpers need.

Reverse: inline the helpers back into each test by a new decision.
