---
type: Decision
title: "Older notice times keep the notice"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Preserve notice"
  - "Drop invalid entry"
recommended: "Preserve notice"
answer: "Preserve notice"
---

**Decision:** Truncate fractional epoch milliseconds when reading a stored notice. Keep its normal expiry. If the timestamp cannot represent a valid date, discard that entry alone.

**Who chose:** Benjamin, by dialog for shortlist row 38.
