---
type: Decision
title: "The night starts at 03:17 UTC, five hours before the proofs' nightly"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-selection#1
options:
  - "03:17 UTC"
  - "08:23 UTC"
  - "07:00 UTC"
recommended: "03:17 UTC"
answer: "03:17 UTC"
---

# The night starts at 03:17 UTC

## Question

At what hour does the nightly forced run of everything on `main` (`ci.yml` on `schedule`) start?

## Answer

Benjamin chose "03:17 UTC"; the agent recommended the same (dialog, 2026-12-09). The dialog first recorded
"08:23 UTC" by mistake; he corrected it in chat the same day ("On the last I meant your recommendation").

`ci.yml`'s `schedule:` is `17 3 * * *`.

## Rationale

Five hours before the proofs' nightly (`proofs-nightly.yml`, `23 8 * * *`), so the two heavy runs do not compete for
runners. The quietest hour of the queue was not measured; the hour can move once the census shows it.

## Options

- **03:17 UTC.** Apart from the proofs' nightly, so the two do not compete for runners.
- **08:23 UTC.** Beside the proofs' nightly: one window to watch, two heavy runs at once.
- **07:00 UTC.** An hour before the proofs' nightly.

## How to reverse it

A new answered decision that supersedes this one, and the cron in `ci.yml`.
