---
type: Decision
title: "Run the check-footprint closing window now instead of waiting for December 11"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Move the window to tonight, Dec 10, 1–4 a.m. Central"
  - "Keep the decided window: Dec 11, 1–4 a.m. Central"
  - "Run the measurement window on DankStation now"
recommended: "Move the window to tonight, Dec 10, 1–4 a.m. Central"
answer: "Do it now."
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-09-check-footprint-the-next-window-is-december-11"
decides: goals/check-footprint#13
---

The December 9 decision scheduled the closing workstation window for December 11, 1 to 4 a.m. Central, only because
step 16 (`ledger-laws:check` on worker threads) was not expected to merge before December 10. Step 16 (`b18680d568`)
and `LawsByFile` merged on December 9, leaving no open pull requests for `goals/check-footprint`.

I chose: "Do it now." The agent had recommended moving the window up to December 10, 1 to 4 a.m. Central, and I chose
to run the remaining workstation measurements immediately instead of waiting for quiet hours.

Turned down:

- **Move the window to tonight, Dec 10, 1–4 a.m. Central.** Waits three hours unnecessarily when the measurements can
  run right away.
- **Keep the decided window: Dec 11, 1–4 a.m. Central.** Delays closing the goal by a day after step 16 has already
  merged.
