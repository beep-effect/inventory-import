---
type: Plan
title: Repository acceptance plan
description: Owners, sequencing and evidence for the five measures in the inventory importer review.
from: explorations/repository-acceptance
---

# Repository acceptance plan

[Specification and acceptance checks](SPEC.md) · [Signed brief](../../explorations/repository-acceptance/BRIEF.md) · [Decisions](../../explorations/repository-acceptance/DECISIONS.md)

| Step | Owner | Starts when | Finish and record | Status |
| --- | --- | --- | --- | --- |
| 1. Quick start | Repository acceptance implementer | Now | Correct the root path, follow the instructions in a fresh clone and record both sample paths, tool versions and the actual messy review counts. | Ready |
| 2. Pin rehearsal | Repository acceptance implementer | Now, independent of step 1 | Exercise the documented repin and recovery in isolation. Record the patch retirement signal, original and candidate pin, commands and results. Fix a demonstrated maintenance or documentation gap and rerun the affected step. | Ready |
| 3. Ship collaborative undo | Existing Alchemy domain uptake Move 3 owner | On that goal's schedule | Link its merged implementation and the revision where the ordinary review uses it. [Owning plan](../alchemy-domain-uptake/PLAN.md) | Dependency |
| 4. Two reviewers, one draft | Repository acceptance implementer | Fixture and test design can start now. Passing acceptance needs step 3. | Exercise both sessions, assert the changed and unchanged group members, reload, and demonstrate the regression fails without the behavior. Wire the test into relevant PRs and exercise the change selection. Update the comparison test and proof guide where the old exception appears. | Open |
| 5. Hosted import and take-back | Repository acceptance implementer with authorized staging test access | Staging has deployed the candidate and the dedicated organization is available | Record the revision, baseline, row accounting, independent inventory read and post-take-back comparison specified in the goal. If staging advances during the journey, verify the revision or repeat. | Open |
| 6. Re-rate | Reviewing agent | Steps 1–5 have evidence | Run the full gate, inspect exact-revision hosted CI, score each metric with evidence and append the closing note. Keep any unmet row open with its owner and reason. | Open |

## Current blocker

Steps 1 and 2 are ready. Step 4's passing proof awaits the normal screen's Move 3 cutover. Step 5 requires authorized access to the dedicated staging organization. If access requires a human, Benjamin provides or designates it through the established account process.

## Choices and evidence

The four [scope decisions and brief approval](../../explorations/repository-acceptance/DECISIONS.md) were recorded on 2026-11-29. Implementation evidence goes under the corresponding step with its revision and run or observation. The earlier 9.2 review is the baseline.
