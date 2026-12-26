---
type: Decision
title: "The tell reaches the helper that wrote the pull request, and only its timer runs"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Repair and turn on"
  - "Turn on both timers"
  - "Leave both off"
recommended: "Repair and turn on"
answer: "Repair and turn on"
superseded_by:
  - "goals/orchestrate/decisions/2026-12-26-the-sweep-timer-is-back-on-and-silent-when-nothing-changed#the half-hour sweep timer stays off"
---

# The tell reaches the helper that wrote the pull request, and only its timer runs

**Question.** When a check fails on a helper's pull request, I read the log and pass it on by hand. A timer that sends
the failing lines to the owner every minute exists, but has been off since 19 December, and it would send them to me
instead of the helper. Should I repair it and turn it on?

**Answer.** Repair and turn on. Benjamin chose it; the agent recommended the same.

**What follows.**

- The provenance footer names the helper's thread beside the root thread when a delegated thread did the work.
  `orchestrator route` and `orchestrator tell` go to the helper, and to the root thread when the helper cannot be found.
- The root thread still owns the pull request. Who may merge it does not change.
- The message says how many checks still run and asks for one push once the run has ended.
- `orchestrator timer install --only tell` turns on the tell timer alone. The half-hour sweep timer stays off.

**Rationale.** The session that wrote the change reads its own failure at once, and nobody carries a log by hand. It
costs one small GitHub query a minute on DankStation.

**Relation.** The two timers stay as
[the sweep's](2026-12-09-a-timer-sends-the-sweep-to-the-holder.md) and
[the tell's](../../../explorations/check-selection/decisions/2026-12-10-the-tell-runs-every-minute.md) decisions built
them. While the sweep timer is off, no sweep is delivered and
[a lapsed lease starts no successor](2026-12-09-a-lapsed-lease-starts-a-successor-thread.md), so the holder renews and
reads the sweep itself at each wake. [The owner is still read from the footer](2026-12-09-an-owner-is-read-from-the-pull-request-footer.md).

**Rejected.**

- Turn on both timers: the half-hour report would come back too.
- Leave both off: every red check waits for the orchestrator to carry it.

**Reverse.** Disable the tell timer with `systemctl --user disable --now beep-orchestrator-tell.timer`. The helper's line
in the footer is optional, so footers with and without it stay readable.
