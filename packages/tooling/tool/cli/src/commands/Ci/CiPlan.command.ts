/**
 * `ci plan`: the partitions a run of CI allocates from the partition table, for a person and for a workflow, and the
 * check an allocated job runs on the plan it was given.
 *
 * @packageDocumentation
 */

import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { PartitionId } from "../Check/CiPartition.schema.ts"
import { ciPlanStep } from "./CiPlan.task.ts"

/**
 * `ci plan [--github] [--verify <partition>] <base>`.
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
    verify: Flag.String("verify").pipe(
      Flag.withDescription(
        "Check the plan given in PLAN for this partition's job: fail when it does not hold the partition or leaves out one with work"
      ),
      Flag.withSchema(PartitionId),
      Flag.optional
    )
  },
  (options) => ciPlanStep(options)
).pipe(
  Command.withShortDescription(
    "The partitions this run allocates from the partition table, and each it leaves out with the reason"
  ),
  Command.withDescription(
    "Reads the run's event from GITHUB_EVENT_NAME (a pull request where none is set) and, on a pull request, the change since the base, as `check profile` reads it. A pull request allocates each partition its change reaches by the partition's profile rule, the root laws on every change; a merge group and a push allocate every partition. Prints each allocated partition with its job's name, required name, weight and reason, and each left out with its reason. With --github, writes `matrix` (a `strategy.matrix.include` of partition, name and required name), `check` and `proofs` (the partitions each required name waits for) and `plan` (the whole plan, as JSON) to GITHUB_OUTPUT, or prints them where it is not set. With --verify <partition>, derives the plan again from the same event and change and compares it with the plan in PLAN (the plan derived here where PLAN is not set): fails, with a sentence for each, when that plan does not hold the partition or leaves out a partition with work. The workflow does not run it yet."
  ),
  examples([
    { words: "origin/main", does: "The plan of a pull request against main" },
    { words: "--github HEAD^1", does: "The plan of this run, written to the step's outputs" },
    {
      words: "--verify web HEAD^1",
      does: "Checks the plan given in PLAN holds the catalog's screens and leaves out no work"
    }
  ])
)
