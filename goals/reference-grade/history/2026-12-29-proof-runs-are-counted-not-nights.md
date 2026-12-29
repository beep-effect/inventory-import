---
type: History
title: "Proof runs are counted, not nights"
description: "The rule for the nightly proofs on the December 24 page was replaced on December 29: seven full proof runs started back to back count, and no night is waited for."
---

# Proof runs are counted, not nights

The [December 24 page](2026-12-24-step-15-review-inputs.md#nightly-proofs) says of the nightly proofs: "Scheduled runs
only, each on its first attempt. Manual runs do not count." Its first slot asks for seven scheduled nights in a row.
That page stays as it was written. Both rules ended on December 29, when Benjamin decided that
[no goal waits for a date](../../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).

## What counts now

The [SPEC](../SPEC.md#acceptance) asks for seven full proof runs, started back to back, that all pass. They take the
place of the seven nights.

- A run started by hand counts. It must be the full one: `proofs-nightly.yml` dispatched with `run` set to `night`,
  which runs the same jobs as the schedule. Its other choices run only a part.
- `gh run list --workflow proofs-nightly.yml` lists the runs. Leave out the `--event schedule` of the December 24
  page, which hides the ones started by hand.
- SLOT 1 of that page is filled by these seven runs, not by a night in December.

## Also changed for the reviewers

The December 24 page notes that person-session has no recorded session. That goal was
[dropped](../../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md)
the same day, so no session is waited for.

The other slots of that page stand. No run was started for this page.
