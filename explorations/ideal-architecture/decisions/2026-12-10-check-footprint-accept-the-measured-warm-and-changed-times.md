---
type: Decision
title: "Record the measured warm check and one-file check:changed times and close check-footprint"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Record the measured numbers and close check-footprint (spin off uncached root laws into a follow-up goal if wanted)"
  - "Add Step 17 to speed up/cache configs:check and the remaining uncached root laws"
  - "Amend the target to match the grown law set without a follow-up goal"
recommended: "Record the measured numbers and close check-footprint (spin off uncached root laws into a follow-up goal if wanted)"
answer: "Record the measured numbers and close check-footprint (spin off uncached root laws into a follow-up goal if wanted)"
decides: goals/check-footprint#13
---

On DankStation after step 16 (`b18680d568`) merged, ten warm runs of `bun run check` measured a median of 98.7 s
(range 93.4–119.9 s, 525 s CPU against the baseline's 90.9 s / 701 s CPU and target of 45.4 s), and ten one-file
`check:changed` runs measured 259.9 s (range 257.5–402.9 s against the baseline's 156.0 s and target of 78.0 s).

Step 16 met its own aim: `@beep/repo-cli#ledger-laws:check` fell from 185.3 s to 37.4 s, warm check CPU fell by 25%,
and code pushes are twice as fast (serial 8m02s against 13m56s retrospective; two at once 7m10s against 15m06s). The
remaining wall time in warm `bun run check` and one-file `check:changed` is uncached root-wide laws added or kept
uncached since December 5 (`configs:check` 76.4 s, `logging-privacy:check` 24.6 s, `schema-operations:check` 30.9 s,
`tags:check` 26.3 s).

I chose to record the measured numbers and close `goals/check-footprint`, spinning off the remaining uncached root laws
into a follow-up goal if wanted. The agent recommended the same.

Turned down:

- **Add Step 17 to speed up/cache `configs:check` and the remaining uncached root laws.** Keeps `check-footprint` open
  for newly added root laws outside its original scope.
- **Amend the target to match the grown law set without a follow-up goal.** Closes the goal without framing the
  remaining uncached root laws as follow-up work.
