/**
 * Record the provider's answer to a read of one resource after trial teardown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"

import type * as Neon from "@distilled.cloud/neon"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"

/**
 * Accept the named provider result for a resource whose identity has already been verified. A readable resource or any other read failure leaves teardown unverified.
 *
 * @category programs
 */
export const confirmTrialRemoval = <A, E, R>({
  resource,
  absentTag,
  read
}: {
  readonly resource: string
  readonly absentTag: string
  readonly read: Effect.Effect<A, E, R>
}): Effect.Effect<void, CommandFailed, R> =>
  read.pipe(
    Effect.matchEffect({
      onSuccess: () => Effect.fail(CommandFailed.make({ message: `Still present: ${resource}.` })),
      onFailure: (error) =>
        P.isTagged(error, absentTag)
          ? Console.log(`Absent: ${resource}.`)
          : Effect.fail(CommandFailed.make({ message: `Could not verify removal of ${resource}.` }))
    })
  )

/**
 * The public run identifiers GitHub gives both the live readback and the removal job.
 *
 * @category programs
 */
export const trialRun = Effect.gen(function* () {
  const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY")
  const run = yield* Config.NonEmptyString("GITHUB_RUN_ID")
  const attempt = yield* Config.NonEmptyString("GITHUB_RUN_ATTEMPT")
  const revision = yield* Config.NonEmptyString("GITHUB_SHA")
  return { stage: "auth-integration", repository, run, attempt, revision }
})

/**
 * The run and resource identifiers from the successful pre-teardown readback and the time they were observed.
 *
 * @see {@link RemovalRecord.Encoded} for the JSON text with `observedAt` and `identifiers`
 * @category schemas
 */
export const RemovalRecord = S.fromJsonString(
  S.Struct({ observedAt: S.DateTimeUtcFromString, identifiers: S.Record(S.String, S.NonEmptyString) })
).pipe(
  $I.annotate("RemovalRecord", {
    description:
      "The run and resource identifiers from the successful pre-teardown readback and the time they were observed."
  })
)

/** The retained live observation, decoded from the workflow output. */
export type RemovalRecord = typeof RemovalRecord.Type

export declare namespace RemovalRecord {
  /**
   * The JSON text published by the live observation job.
   *
   * @see {@link RemovalRecord} for the decoder for the observation time and identifiers
   * @category schemas
   */
  export type Encoded = string
}

/**
 * Compare every resource and the originating Actions run against the retained readback.
 *
 * @category rules
 */
export const matchesRemovalRecord: {
  /**
   * Data-last form for checking an observation against retained identifiers.
   *
   * **Example** (Matching the recorded run)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { matchesRemovalRecord } from "./TrialRemoval.task.ts"
   *
   * pipe({ run: "12" }, matchesRemovalRecord({ run: "12" }))
   * // => true
   * ```
   */
  (expected: R.ReadonlyRecord<string, string>): (observed: R.ReadonlyRecord<string, string>) => boolean
  /**
   * Data-first form for comparing both sets of identifiers directly.
   *
   * **Example** (Rejecting a different observed run)
   *
   * ```ts
   * import { matchesRemovalRecord } from "./TrialRemoval.task.ts"
   *
   * matchesRemovalRecord({ run: "13" }, { run: "12" })
   * // => false
   * ```
   */
  (observed: R.ReadonlyRecord<string, string>, expected: R.ReadonlyRecord<string, string>): boolean
} = dual(2, R.makeEquivalence<string, string>(Equivalence.String))

type DeletedProjectRecord = Pick<Neon.ProjectListItem, "id" | "org_id" | "owner_id" | "deleted_at">

const deletionRecordMissing =
  "Removal unverified: Neon did not return a deletion record for this project in the trial organization."

/**
 * Require Neon's positive deleted-project record in the recorded organization. A hidden active project
 * and an expired recovery window both leave removal unverified.
 *
 * @category rules
 */
export const hasDeletedProject = (input: {
  readonly project: string
  readonly organization: string
  readonly observedAt: DateTime.Utc
  readonly records: ReadonlyArray<DeletedProjectRecord>
}): boolean =>
  A.some(
    input.records,
    (record) =>
      record.id === input.project &&
      record.org_id === input.organization &&
      record.owner_id === input.organization &&
      O.fromUndefinedOr(record.deleted_at).pipe(
        O.flatMap((at) => DateTime.make(at)),
        O.exists(DateTime.isGreaterThanOrEqualTo(input.observedAt))
      )
  )

/**
 * Wait for Neon's deleted-project listing to show the trial project in its owning organization at or after the live
 * readback. A provider read failure stops immediately; a missing record repeats on a bounded schedule and then fails
 * closed.
 *
 * @category programs
 */
export const confirmDeletedProject = <E, R>({
  project,
  organization,
  observedAt,
  list
}: {
  readonly project: string
  readonly organization: string
  readonly observedAt: DateTime.Utc
  readonly list: Effect.Effect<ReadonlyArray<DeletedProjectRecord>, E, R>
}): Effect.Effect<void, CommandFailed, R> =>
  list.pipe(
    Effect.mapBoth({
      onFailure: () =>
        CommandFailed.make({
          message: "Removal unverified: Neon could not list deleted projects in the trial organization."
        }),
      onSuccess: (records) => hasDeletedProject({ organization, project, observedAt, records })
    }),
    Effect.repeat({ schedule: Schedule.spaced("10 seconds"), times: 24, until: (found) => found }),
    Effect.flatMap((found) =>
      found ? Effect.void : Effect.fail(CommandFailed.make({ message: deletionRecordMissing }))
    )
  )
