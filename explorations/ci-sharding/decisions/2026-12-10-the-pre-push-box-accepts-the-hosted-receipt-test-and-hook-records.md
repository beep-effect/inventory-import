---
type: Decision
title: "The pre-push single-source acceptance box is met by the hosted receipt test and recorded Hook runs"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept the hosted CI receipt test and recorded Hook entries"
  - "Run one live preflight on DankStation"
  - "Hold until December 11's check-footprint push window"
recommended: "Accept the hosted CI receipt test and recorded Hook entries"
answer: "Accept the hosted CI receipt test and recorded Hook entries"
decides: goals/ci-plan
---

Benjamin chose "Accept the hosted CI receipt test and recorded Hook entries"; the agent recommended the same.

PR `#1581` (`37ce5af990`, landed in batch `#1594` as `243c19a9dc`) removed the remaining `check profile` subprocess
calls from `PrePushPlan.task.ts` so `prePushPlan` derives every `LOCAL` and `CI ONLY` step from one `ci plan --github`
call. `PrePushPlan.test.ts` fails if `check profile` is called and verifies on a single-package change that
`prePushPlan`'s printed receipt matches `ci plan` (`planFor`), green on hosted CI. Alongside that test, DankStation's
check record already logs live post-step-3b `Hook` pushes against the planned partitions (for instance `mxgwd2e1-u127p2`).

What was chosen:

- Check off `SPEC.md`'s pre-push single-source acceptance box now, citing `PrePushPlan.task.ts`, `PrePushPlan.test.ts`,
  and recorded post-step-3b `Hook` runs (`mxgwd2e1-u127p2`).
- Keep DankStation's workstation compute hold unbroken.

Not chosen:

- **Run one live preflight on DankStation.** Runs local compiler and check work during the active compute hold only to
  repeat an already-recorded hook execution.
- **Hold until December 11's check-footprint push window.** Leaves the `SPEC.md` box open despite `PrePushPlan.test.ts`
  and recorded `Hook` pushes already proving single-source selection.
