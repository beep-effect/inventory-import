---
type: Decision
title: "The Result step names the parts of Not imported"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Split it into named parts"
  - "Leave it as a residual"
recommended: "Split it into named parts"
answer: "Split it into named parts"
decides: goals/fallow-burndown#6
---

# The Result step names the parts of Not imported

**Question.** On main `39ca0fe91`, the Result step shows "Not imported 43" as one number, while the confirm sheet
named its parts (Needs a decision 22, Cannot import 21). Should a follow-up split it?

**Answer.** The orchestrator, to whom Benjamin delegated the night's decisions, chose the recommendation. A
follow-up pull request shows the left-out rows in their named parts, as `docs/standards/after-confirm.md` already
asks. Each number is read back from what is stored, and the parts add up to the rows in the file. It is looked at
on screen before it is called done.

**What the build needs first.** A confirmed import does not store which unsettled rows needed a decision and which
could not be imported. Confirm stores each unsettled row's outcome first, in the reason JSON
([where it lives](../explorations/ideal-architecture/decisions/2026-12-09-an-unsettled-rows-outcome-is-stored-in-its-reason.md)),
and the Result step's parts follow. Imports confirmed before that show their unsettled rows under one label with a
note saying why.

**Rationale.** The standard says never one lump. The person can then compare each part with what the review told
them before Confirm.
