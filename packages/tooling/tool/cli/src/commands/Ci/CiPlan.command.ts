/**
 * `ci plan`: the partitions a run of CI allocates from the partition table, for a person and for a workflow, and the
 * check an allocated job runs on the plan it was given.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { PartitionId } from "../Check/CiPartition.schema.ts"
import { ciPlanStep } from "./CiPlan.task.ts"

/**
 * `ci plan [--github] [--pr <number>] [--verify <partition>]... <base>`.
 *
 * @category programs
 */
export const ciPlanCommand = Command.make(
  "plan",
  {
    base: Argument.String("base").pipe(
      Argument.withDescription("The commit the change is compared with, as `check profile` takes it (HEAD^1 on CI)")
    ),
    github: Flag.Boolean("github").pipe(
      Flag.withDescription(
        "Also write the matrix, the partitions each required name waits for and the plan to the step's outputs"
      ),
      Flag.withDefault(false)
    ),
    verify: Flag.Literals("verify", PartitionId.literals).pipe(
      Flag.withDescription(
        "Check the plan given in PLAN for this partition's job: fail when it does not hold the partition or leaves out one with work. Repeat for each partition a packed runner runs"
      ),
      Flag.atLeast(1),
      Flag.optional
    ),
    pr: Flag.Int("pr").pipe(
      Flag.withDescription(
        "Mirror the plan's computed marks (`lane:*`, `skipped:*`) as GitHub labels on this pull request when `--github` is set"
      ),
      Flag.optional
    )
  },
  ({ base, github, verify, pr }) => ciPlanStep({ base, github, verify: O.getOrElse(verify, A.empty<PartitionId>), pr })
).pipe(
  Command.withShortDescription(
    "The partitions this run allocates from the partition table, and each it leaves out with the reason"
  ),
  Command.withDescription(
    "Reads the run's event from GITHUB_EVENT_NAME (a pull request where none is set) and the change, as `check profile` reads it: a pull request's since the base, a merge group's since GROUP_BASE, the merge queue's push to main (QUEUE_PUSH) since PUSH_BASE. These three allocate each partition the change reaches by the partition's profile rule, the root laws on every change; any other push and the night allocate every partition. Prints each allocated partition with its job's name, required name, weight and reason, and each left out with its reason. With --github, writes to GITHUB_OUTPUT, or prints where it is not set: `jobs` (the jobs of ci.yml the plan gives work, as JSON; when documents alone changed the plan job itself runs the laws, so `laws` is left out), `started` (the jobs of their own started beside the matrices), one matrix for each job (`laws`, `parts`, `model` and `reason`), `check` and `proofs` (the partitions each required name waits for), `check_skipped` and `proofs_skipped` (what the plan left out of each, in words), `root_law_parts` and `docs_law_parts` (the first-stage `--part` flags for the plan job), and `plan` (the whole plan, as JSON), and writes the plan's computed marks and tables to GITHUB_STEP_SUMMARY. On the merge queue's push it first asks turbo which partitions have every result in the shared cache, runs nothing, and packs those onto shared runners; it prints which they are and why the others are not, and packs as on any other run when turbo does not answer within 40 seconds. With --pr <number> beside --github on a pull request, mirrors the computed `lane:*` and `skipped:*` marks as GitHub labels (advisory only; no gate reads labels). With --verify <partition>, repeated for each partition a runner runs, derives the plan again from the same event and change and compares it with the plan in PLAN (the plan derived here where PLAN is not set): fails, with a sentence for each, when that plan does not hold a partition or leaves out a partition with work. `ci.yml`'s plan job runs it with --github, and each allocated job with --verify before its work."
  ),
  examples([
    { words: "origin/main", does: "The plan of a pull request against main" },
    { words: "--github HEAD^1", does: "The plan of this run, written to the step's outputs" },
    {
      words: "--verify web HEAD^1",
      does: "Checks the plan given in PLAN holds the catalog's screens and leaves out no work"
    },
    {
      words: "--verify two-reviewers --verify web HEAD^1",
      does: "Checks the same for both partitions a packed runner runs"
    }
  ])
)
