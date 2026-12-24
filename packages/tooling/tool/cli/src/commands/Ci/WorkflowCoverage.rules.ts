/**
 * Match the fleet's matrix work steps against the partition table shipped by the checkout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { isMap, isSeq, parseDocument } from "yaml"

import type { Journey, LawsShard, Partition, PlanEvent } from "../Check/CiPartition.schema.ts"
import { PartitionWork } from "../Check/CiPartition.schema.ts"
import { jobOf, journeysOf, partitionExtrasFor } from "../Check/CiPlan.rules.ts"

/**
 * The commit whose fleet-ci.yml GitHub runs, as git names it from the checkout.
 *
 * **Details**
 *
 * A run on main and a run on a release branch use the checked-out file: ci.yml gives a release branch its own copy. On
 * other refs GitHub calls fleet-ci.yml@main.
 * GITHUB_WORKFLOW_SHA identifies the caller. The called workflow can be older than origin/main if main
 * advances before checkout. After support lands, push again or rerun the whole run. Rerunning only failed
 * jobs keeps the earlier called workflow.
 *
 * @category getters
 */
export const fleetRevision = ({ event, ref }: { readonly event: PlanEvent; readonly ref: string }): string =>
  event !== "pull_request" &&
  event !== "merge_group" &&
  (ref === "refs/heads/main" || Str.startsWith("refs/heads/release/")(ref))
    ? "HEAD"
    : "origin/main"

const verified = (condition: string) => `\${{ !cancelled() && steps.verified.outcome == 'success' && ${condition} }}`

// Root shards share a step that forwards the complete matrix selection. Documentation runs on its own.
const coversLaw = ({
  shard,
  named,
  run,
  condition
}: {
  readonly shard: LawsShard
  readonly named: string
  readonly run: string
  readonly condition: unknown
}): boolean =>
  shard === "Root"
    ? condition === verified("!contains(matrix.partitions, 'laws-documentation')") &&
      Str.includes("check laws --shard root --part ${{ join(matrix.partitions, ' --part ') }}")(run)
    : condition === verified(named) && Str.includes("check laws --shard documentation")(run)

/** One step of a job: its command, empty where it uses an action, and its condition as written. */
interface WorkflowStep {
  readonly run: string
  readonly condition: unknown
}

const everyRow = "${{ !cancelled() && steps.verified.outcome == 'success' }}"

/** The step that hands a command every partition of its row, whatever the partitions are. */
const runsRow = (input: { readonly steps: ReadonlyArray<WorkflowStep>; readonly command: string }): boolean =>
  A.some(input.steps, ({ run, condition }) => condition === everyRow && Str.includes(input.command)(run))

/** What the step of each browser journey runs. */
const journeyCommands: R.ReadonlyRecord<Journey, string> = {
  TwoReviewers: "bun run --cwd apps/inventory two-reviewers -- --expect chosen",
  ApiReference: "bun run beep app journey api-reference",
  BrowserAccounts: "bun run beep app journey browser-accounts",
  Username: "bun run beep app journey username",
  BrowserHandoff: "bun run beep app journey browser-handoff",
  ImportSeries: "bun run beep app journey import-series"
}

/** Whether some step names each extra in its condition. */
const runsExtras = (input: {
  readonly steps: ReadonlyArray<WorkflowStep>
  readonly extras: ReadonlyArray<string>
}): boolean =>
  A.every(input.extras, (extra) =>
    A.some(
      input.steps,
      ({ condition }) => P.isString(condition) && Str.includes(`contains(matrix.extras, '${extra}')`)(condition)
    )
  )

/** The step that hands `ci work` every partition of its row, and a step for each extra the partition has. */
const runsWork = (input: {
  readonly steps: ReadonlyArray<WorkflowStep>
  readonly extras: ReadonlyArray<string>
}): boolean =>
  A.some(
    input.steps,
    ({ run, condition }) =>
      condition === everyRow &&
      Str.includes("beep ci work ")(run) &&
      Str.includes("${{ join(matrix.partitions, ' ') }}")(run)
  ) && runsExtras(input)

/**
 * Whether the job runs a partition from the table alone: its laws, or its package and turbo work, through the step
 * that takes the row's partitions, with a step for each extra and each browser journey the table gives it.
 */
const coveredByTable = (input: {
  readonly partition: Partition
  readonly steps: ReadonlyArray<WorkflowStep>
}): boolean => {
  const { partition, steps } = input
  const extras = partitionExtrasFor({ partition, tasks: O.none() })
  const journeys = journeysOf(partition)
  return PartitionWork.match({
    Laws: () => runsRow({ steps, command: "beep check laws --part ${{ join(matrix.partitions, ' --part ') }}" }),
    Journeys: () =>
      A.every(journeys, (journey) =>
        A.some(
          steps,
          ({ run, condition }) =>
            condition === verified(`contains(matrix.journeys, '${journey}')`) &&
            Str.includes(journeyCommands[journey])(run)
        )
      ) && runsExtras({ steps, extras }),
    Packages: () => runsWork({ steps, extras }),
    Turbo: () => runsWork({ steps, extras }),
    Started: () => false
  })(partition.work)
}

/**
 * Whether one step names the partition and runs its work. A pull request runs main's copy of the workflow, so a
 * checkout that already has the table-driven steps still has to accept a main that names each partition.
 *
 * Only a work step counts. A cache restore, an upload or a verification of the plan cannot cover a row.
 */
const covers = ({
  partition,
  run,
  condition
}: WorkflowStep & {
  readonly partition: Partition
}): boolean => {
  const named = `contains(matrix.partitions, '${partition.id}')`
  if (PartitionWork.guards.Laws(partition.work)) {
    return coversLaw({ shard: partition.work.shard, named, run, condition })
  }
  if (partition.id === "reason") return condition === undefined && Str.includes("turbo run reason ")(run)
  if (
    condition !== verified(named) &&
    condition !==
      verified(
        `(${named} || (contains(matrix.partitions, 'two-reviewers') && !contains(fromJSON(needs.plan.outputs.check), 'journeys-second')))`
      )
  )
    return false
  return /\b(?:turbo run|beep check packages|beep app journey|two-reviewers --)/.test(run)
}

/**
 * Refuse a matrix partition when the fleet workflow has no recognized work step for its selector.
 * Started jobs invoke verification in their own job and have no matrix partition selector.
 *
 * @category getters
 */
export const uncoveredPartitions = (input: {
  readonly workflow: string
  readonly partitions: ReadonlyArray<Partition>
}) => {
  const doc = parseDocument(input.workflow)
  return A.filter(input.partitions, (partition) => {
    const job = jobOf(partition)
    if (O.isNone(job)) return false
    const steps = doc.getIn(["jobs", job.value, "steps"], true)
    if (A.isReadonlyArrayNonEmpty(doc.errors) || !isSeq(steps)) return true
    const read = A.map(A.filter(steps.items, isMap), (step): WorkflowStep => {
      const run = step.get("run")
      return { run: P.isString(run) ? run : "", condition: step.get("if") }
    })
    return !(coveredByTable({ partition, steps: read }) || A.some(read, (step) => covers({ partition, ...step })))
  })
}
