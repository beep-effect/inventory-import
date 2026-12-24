/**
 * Match the fleet's matrix work steps against the partition table shipped by the checkout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { isMap, isSeq, parseDocument } from "yaml"

import type { LawsShard, Partition, PlanEvent } from "../Check/CiPartition.schema.ts"
import { PartitionWork } from "../Check/CiPartition.schema.ts"
import { jobOf } from "../Check/CiPlan.rules.ts"

/**
 * Only a run on main itself can use the checked-out file. On other refs GitHub calls fleet-ci.yml@main.
 * GITHUB_WORKFLOW_SHA identifies the caller. The called workflow can be older than origin/main if main
 * advances before checkout. After support lands, push again or rerun the whole run. Rerunning only failed
 * jobs keeps the earlier called workflow.
 *
 * @category getters
 */
export const fleetRevision = ({ event, ref }: { readonly event: PlanEvent; readonly ref: string }): string =>
  ref === "refs/heads/main" && event !== "pull_request" && event !== "merge_group" ? "HEAD" : "origin/main"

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

/** Only a work step counts. A cache restore, an upload or a verification of the plan cannot cover a row. */
const covers = ({
  partition,
  run,
  condition
}: {
  readonly partition: Partition
  readonly run: string
  readonly condition: unknown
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
    return !A.some(steps.items, (step) => {
      if (!isMap(step)) return false
      const run = step.get("run")
      return P.isString(run) && covers({ partition, run, condition: step.get("if") })
    })
  })
}
