---
type: Decision
title: "Lane f changes the contract only, and each contract caller moves with its own lane"
date: 2026-12-01
state: answered
---

Twenty of the 22 places goals/schema-and-unions found in `packages/catalog/contract` are exported makers, codecs or
shapes. Their callers are in catalog-domain, catalog-host and catalog-web (lanes h, j and k, which wait for
alchemy-domain-uptake's move 3), and `decidedByPerson` is also called from `packages/review`, where ui-grammar's step 10
is building. Asked by dialog on 2026-12-01, in schema-and-unions lane f. Benjamin delegated this decision to the
orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

Lane f moves each place inside the contract and keeps every exported name and signature, so no file in domain, host,
web or review changes. A codec becomes a schema behind the same function name, and an if-chain becomes the union's
`match`. The hand makers (census lines 5, 7, 8, 10 and 12) and the shape changes (1 `CatalogColumn`, 6
`decidedByName`, 13 `itemFilterVariants`) are kept. Each kept line names the lane that removes it (h, j or k), and
that lane removes a maker when it moves the maker's callers.

The other choices were to rename the callers in the three catalog packages in lane f (about 40 files, colliding with
move 3's open work there), or to hold the contract until move 3 lands.
