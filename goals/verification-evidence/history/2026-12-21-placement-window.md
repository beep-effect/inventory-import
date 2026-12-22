---
type: History
title: The December edit window and the pilot checks after the nightly repair
description: Two hook changes interrupt the proposed baseline. Both completion checks rejected an older successful verification job after main changed.
---

# The December edit window and the pilot checks after the nightly repair

## Step 7

The [three-day census](2026-12-21-scheduled-and-pressure.md) already crossed changes in
document and Python checks. On December 21 at 04:55 UTC, [#2180](https://github.com/beep-effect/inventory-import/pull/2180)
added type feedback from the shared checker. At 06:32 UTC, [#2193](https://github.com/beep-effect/inventory-import/pull/2193)
changed how the edit hook batches schema advice and records its cost. Both landed during
the proposed December 18–25 baseline.

December 22 at 00:00 UTC is the earliest possible new start after those merges. The merge
times alone cannot establish when each harness picked up the change. Check the recorded
hook versions, write times and delivery coverage before counting a week. The matched replay,
the change of placement and the second week still need evidence.

At 18:32:53 UTC the shared type checker on DankStation stopped. Its user service
reported `Result=oom-kill` and a peak of 2,147,483,648 bytes. The
[service limit](../../back-pressure/history/2026-12-21-shared-checker.md)
allows edit checks to continue without type feedback. A recorded edit alone therefore
cannot establish that its type check ran. Include the service interruption when
checking delivery coverage before starting the baseline.

## Step 5

On main at `822ab45bf0`, I ran `bun run beep goals evidence` and `bun run beep goals done`
for both `workflow-table` and `take-back-agreement`. The reports returned exit code zero
and named the [successful job on the preceding main](https://github.com/beep-effect/inventory-import/actions/runs/50807955285/job/156798898612)
at `96f2ceebec`. Both listed stale inputs. Both completion commands exited 1.

The [evidence reader](../../../packages/tooling/tool/cli/src/commands/Goals/GoalEvidence.task.ts)
compares the repository tree outside docs and goals. [#2219](https://github.com/beep-effect/inventory-import/pull/2219)
changed files under apps and packages. The two pilot receipts need a fresh successful job.

The [verification job for the new push](https://github.com/beep-effect/inventory-import/actions/runs/50818279885/job/156835524519)
passed at 14:16:20 UTC. A second reading while the push workflow was still queued returned
the older job again. The reader selects the latest **completed push workflow** before
looking up its verification job. Wait for the workflow to finish before checking both pilots
again. A manual dispatch does not supply a push receipt.

The next main revision, `1ad6e48c18`, changed the dependency lock and package manifests.
I ran `bun run beep goals done <slug>` for all 132 goals on that clean checkout.
The command printed complete for 113 and not complete for 19. Comparing the two sets
with the audit at `96f2ceebec` identified exactly two changes. Both pilots rejected the
same older job because the inputs had changed. At 14:41 UTC the [dependency push](https://github.com/beep-effect/inventory-import/actions/runs/50823919635)
and the preceding push were both queued. A receipt for the preceding push alone would
still predate the dependency changes.

After that preceding push completed, I ran both commands for both pilots again on clean
main at `fd11af8f56`. Each evidence report advanced from `96f2ceebec` to the successful
job at `822ab45bf0`. Each still reported stale inputs, and both completion checks exited 1.
The [push at the checked revision](https://github.com/beep-effect/inventory-import/actions/runs/50827291953)
was queued. This confirms that the reader picks up a newly completed workflow while
continuing to reject a receipt that predates code changes.

After that push completed, both evidence reports on clean main at `fd11af8f56`
named the [verification job for that revision](https://github.com/beep-effect/inventory-import/actions/runs/50827291953/job/156867703597).
Each returned success with an empty problem list. The two completion commands printed
`goals/workflow-table: complete` and `goals/take-back-agreement: complete`.
These results verify the pilots. They do not supply either week of hook observations.

On main at `a04ec2c364`, both reports named the same revision for the current tree
and the source of the [verification job](https://github.com/beep-effect/inventory-import/actions/runs/50862177591/job/156987278263).
The job returned success for `workflow-action-journal` and `take-back-split`. Each
receipt had an empty problem list. The completion commands again printed
`goals/workflow-table: complete` and `goals/take-back-agreement: complete`.
