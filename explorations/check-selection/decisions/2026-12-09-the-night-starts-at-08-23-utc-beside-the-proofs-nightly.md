---
type: Decision
title: "The night starts at 08:23 UTC, beside the proofs' nightly"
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
answer: "08:23 UTC"
---

# The night starts at 08:23 UTC

## Question

At what hour does the nightly forced run of everything on `main` (`ci.yml` on `schedule`) start?

## Answer

Benjamin chose "08:23 UTC"; the agent recommended "03:17 UTC". He chose against the recommendation (dialog,
2026-12-09): the night starts at the same minute as the proofs' nightly (`proofs-nightly.yml`, `23 8 * * *`).

`ci.yml`'s `schedule:` is `23 8 * * *`.

## Consequences

Both heavy nightly runs start together and compete for runners, so each may wait longer for one and take longer to
end. In return there is one nightly window to watch: a red morning is read once, from both runs.

## Options

- **03:17 UTC.** Apart from the proofs' nightly, so the two do not compete for runners. The quietest hour of the
  queue was not measured.
- **08:23 UTC.** Beside the proofs' nightly: one window to watch, two heavy runs at once.
- **07:00 UTC.** An hour before the proofs' nightly.

## How to reverse it

A new answered decision that supersedes this one, and the cron in `ci.yml`.
