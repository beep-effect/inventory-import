---
type: Decision
title: "AI elapsed durations encode as truncated whole milliseconds"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Truncate at encoding"
  - "Allow fractional milliseconds"
recommended: "Truncate at encoding"
answer: "Truncate at encoding"
decides: goals/canonical-effect-time
---

Keep the complete measured Duration until the response encoder. Reject negative elapsed time. The existing integer wire sends 1 for a measured 1.25 milliseconds. A fractional protocol would change the generated contract and clients. Revisit with a versioned API.
