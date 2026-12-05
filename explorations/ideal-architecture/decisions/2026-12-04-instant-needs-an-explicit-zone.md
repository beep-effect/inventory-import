---
type: Decision
title: "Public instants require an explicit zone"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Require valid ISO date-times with an explicit zone"
  - "Preserve all previously accepted inputs"
  - "Accept only the canonical UTC writer format"
recommended: "Require valid ISO date-times with an explicit zone"
answer: "Require valid ISO date-times with an explicit zone"
decides: goals/canonical-effect-time
---

Public kernel Instant input must name a real calendar date and a time with Z or a numeric offset. The decoder
normalizes the identified instant to UTC. Slash dates, implicit zones and impossible dates such as February 30
fail at the boundary. The normalized four-digit UTC year range and the canonical D1 writer format stay in force.
