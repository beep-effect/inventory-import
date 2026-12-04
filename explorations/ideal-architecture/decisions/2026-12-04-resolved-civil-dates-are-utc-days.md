---
type: Decision
title: "The runtime value of a resolved civil date"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "UTC calendar day"
  - "Calendar parts value"
recommended: "UTC calendar day"
answer: "UTC calendar day"
decides: goals/canonical-effect-time
---

Benjamin chose a validated UTC-midnight DateTime for a resolved civil date. Encode and render the date in UTC so timezones cannot change the chosen calendar day. Keep the raw file text and competing readings until the person chooses. A separate parts value would add a second runtime representation. Revisit if a product field acquires local-zone semantics.
