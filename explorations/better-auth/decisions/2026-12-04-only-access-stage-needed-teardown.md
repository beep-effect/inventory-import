---
type: Decision
title: "The access stage was the only deployed stage"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Only access stage"
  - "Also torn down"
  - "Separate stage unresolved"
recommended: "Only access stage"
answer: "Only access stage"
decides: goals/auth-provider-foundations#7
---

# The access stage was the only deployed stage

Benjamin confirmed the separate inbox stage was never deployed. At 03:24 UTC on December 5, fresh provider reads returned HTTP 404 for the site and model Workers, D1, Hyperdrive, both Neon branches and the dedicated Neon project. The preview account and the free Neon organization remained readable. This closes the resource disposition for the [access trial](../../../goals/auth-provider-foundations/history/2026-12-05-access-trial-receipt.md).
