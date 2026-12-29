---
type: Decision
title: "Whether three short packages leave the companions' job"
date: 2026-12-27
state: answered
chose: orchestrator
asked: delegated
options:
  - "Move the three packages"
  - "Second worker only"
  - "Keep github-actions' worker"
  - "Wait for the orchestrator"
recommended: "Move the three packages"
answer: "Move the three packages"
decides: goals/five-minute-jobs#3
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-29-the-three-packages-moved-with-pull-request-2480#where it stands"
---

# Whether three short packages leave the companions' job

## Question

The job that checks agent-record, github-actions and three other packages reached 296 seconds in a merge group; the
ceiling is 300. May the client, the catalog's contract and the vocabulary move to the runner of the short packages?

## Where it stands

The three packages moved with pull request 2467. The orchestrator settled it on 28 December, and Benjamin has not
confirmed it.

The orchestrator had asked for a second test worker first, with no package moved, and then for github-actions to keep
its worker between files if a run still passed 240 seconds. Its machine could not be reached from about 05:55 UTC on
27 December. Benjamin was asked in the dialog, and no answer came within the hour. The timer then took the recommended
option, as the standing rule says for a choice that is easy to undo.

## Options

- **Move the three packages.** With the tests that pull request 2467 brings, six hosted runs took 193 to 282 seconds,
  and the job that receives the packages 182 to 241. A full merge group still starts 41 jobs, and every test file
  keeps a worker of its own.
- **Second worker only.** 172 to 262 seconds in eight runs on today's tests. One of four runs with the coming tests
  took 308.
- **Keep github-actions' worker.** Its test files would share one worker. The gain is an estimate of 13 seconds, and a
  test could then pass because of what an earlier file left behind.
- **Wait for the orchestrator.** The job stays near 296 seconds on `main`, and the measured week starts later.

## Reversing it

Move the three names back in `CiPartitions.data.ts`, with the two weights. Then change the tests that name them: the
package filters in `PrePushPlan.test.ts`, and the packing in `CiPlan.test.ts` if a weight moves a part to another
runner. The measurements are in
[the record](../../../goals/five-minute-jobs/history/2026-12-27-two-test-workers-for-the-companions.md).
