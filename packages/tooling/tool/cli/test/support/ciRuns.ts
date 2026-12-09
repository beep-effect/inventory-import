/**
 * The runs, jobs and pull requests the tests of the CI census and the relevance report build, each passed or whole
 * unless the test says otherwise, so the three share one builder of each.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { Conclusion } from "../../src/commands/Ci/Census.schema.ts"
import { WorkflowJob, WorkflowRun } from "../../src/commands/Ci/Census.schema.ts"
import { PullRequestRead } from "../../src/commands/Ci/CensusPulls.schema.ts"

/** An instant from its ISO 8601 text. */
export const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

/** A conclusion given, or success. */
const concluded = (conclusion: Conclusion | undefined): O.Option<Conclusion> =>
  O.fromUndefinedOr(conclusion).pipe(
    O.getOrElse((): Conclusion => "success"),
    O.some
  )

/**
 * A run made at `made`, a first attempt of a pull request that passed, on no branch, unless the test says otherwise.
 */
export const runOf = (fields: {
  readonly id: number
  readonly made: string
  readonly event?: string
  readonly conclusion?: Conclusion
  readonly branch?: string
  readonly attempt?: number
}): WorkflowRun =>
  WorkflowRun.make({
    id: fields.id,
    event: O.getOrElse(O.fromUndefinedOr(fields.event), () => "pull_request"),
    conclusion: concluded(fields.conclusion),
    head_branch: O.fromUndefinedOr(fields.branch),
    run_attempt: O.getOrElse(O.fromUndefinedOr(fields.attempt), () => 1),
    created_at: at(fields.made)
  })

/**
 * A job made at `made` (else when it started, else at midnight on 1 December), started and completed at these times,
 * which passed unless the test says otherwise.
 */
export const jobOf = (fields: {
  readonly name: string
  readonly made?: string
  readonly started?: string
  readonly completed?: string
  readonly conclusion?: Conclusion
}): WorkflowJob =>
  WorkflowJob.make({
    name: fields.name,
    conclusion: concluded(fields.conclusion),
    created_at: O.fromUndefinedOr(fields.made).pipe(
      O.orElse(() => O.fromUndefinedOr(fields.started)),
      O.getOrElse(() => "2026-12-01T00:00:00Z"),
      at
    ),
    started_at: O.map(O.fromUndefinedOr(fields.started), at),
    completed_at: O.map(O.fromUndefinedOr(fields.completed), at)
  })

/** A pull request on `branch`, open from `opened`, with these paths, whole unless the test says otherwise. */
export const pullOf = (fields: {
  readonly number: number
  readonly branch?: string
  readonly opened?: string
  readonly closed?: string
  readonly merged?: string
  readonly paths?: ReadonlyArray<string>
  readonly fileCount?: number
}): PullRequestRead => {
  const paths = O.getOrElse(O.fromUndefinedOr(fields.paths), () => ["src/a.ts"])
  return PullRequestRead.make({
    number: fields.number,
    headRefName: O.getOrElse(O.fromUndefinedOr(fields.branch), () => "topic"),
    createdAt: O.fromUndefinedOr(fields.opened).pipe(
      O.getOrElse(() => "2026-11-30T00:00:00Z"),
      at
    ),
    closedAt: O.map(O.fromUndefinedOr(fields.closed), at),
    mergedAt: O.map(O.fromUndefinedOr(fields.merged), at),
    paths,
    fileCount: O.fromUndefinedOr(fields.fileCount).pipe(
      O.getOrElse(() => paths.length),
      O.some
    )
  })
}
