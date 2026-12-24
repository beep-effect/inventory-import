/**
 * The completed record of one activity run: its start-time facts, the
 * entities it generated, when it ended and how it ended.
 *
 * **Details**
 *
 * `id` is the `activity/v1` id minted from `start` alone, so `generated`,
 * `ended` and `outcome` stay outside the id. {@link verifyActivityRecord} re-mints the id
 * from `start` and refuses a record whose id does not match.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ActivityId, ContentHash } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ActivityStart, mintActivityId } from "./ActivityStart.ts"
import type { PreimageMintError } from "./Mint.ts"
import { $I } from "./internal/identity.ts"

/**
 * How an attributed activity run ended.
 *
 * **Details**
 *
 * How an attributed run ended: `Completed` on success, `Failed` on a typed failure. A defect or an interruption
 * records no activity.
 *
 * **Example** (Check an outcome)
 *
 * ```ts
 * import { ActivityOutcome } from "@beep/jsonc/ActivityRecord"
 *
 * ActivityOutcome.is.Failed("Failed") // => true
 * ```
 *
 * @see {@link ActivityOutcome.Encoded} for the input alternatives `"Completed"` and `"Failed"`
 * @category models
 */
export const ActivityOutcome = LiteralKit(["Completed", "Failed"]).pipe(
  $I.annotate("ActivityOutcome", { description: "How an attributed activity run ended." })
)

export type ActivityOutcome = typeof ActivityOutcome.Type
export declare namespace ActivityOutcome {
  /**
   * `ActivityOutcome` as it is encoded.
   *
   * @see {@link ActivityOutcome} for the schema that distinguishes the cases `"Completed"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Completed" | "Failed"
}

/**
 * The completed record of one activity run.
 *
 * **Details**
 *
 * One `prov:Activity`: the id minted from its start, the start-time facts, what it generated, when it ended and
 * how.
 *
 * The record never ends before it starts, and a failed run generated nothing.
 *
 * {@link ActivityStart} captures the initial facts. {@link ActivityOutcome} describes how the activity ended.
 *
 * **Example** (Record a completed run)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 * import { IRI } from "@beep/iri/Iri"
 * import { ActivityId, ContentHash } from "@beep/schema/ContentHash"
 * import { ActivityPin, ActivityStart } from "@beep/jsonc/ActivityStart"
 * import { ActivityRecord } from "@beep/jsonc/ActivityRecord"
 *
 * const start = ActivityStart.make({
 *   operation: IRI.make("https://example.org/ops/extract"),
 *   pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty(),
 *   started: DateTime.makeUnsafe(0),
 * })
 * const record = ActivityRecord.make({
 *   id: ActivityId.make(ContentHash.make(`sha256:${Str.repeat(64)("0")}`)),
 *   start,
 *   generated: HashSet.empty(),
 *   ended: DateTime.makeUnsafe(5),
 *   outcome: "Completed",
 * })
 *
 * record.outcome // => "Completed"
 * ```
 *
 * @see {@link ActivityRecord.Encoded} for fields such as `id` and `start`
 * @see {@link verifyActivityRecord} for how to check that the id matches the recorded start
 * @category models
 */
export class ActivityRecord extends S.Opaque<ActivityRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ActivityId,
    start: ActivityStart,
    generated: CanonicalHashSet(ContentHash).annotateKey({ description: "Content entities the run generated." }),
    ended: S.DateTimeUtcFromMillis.annotateKey({ description: "When the run ended, in epoch milliseconds." }),
    outcome: ActivityOutcome
  })
    .check(
      S.makeFilter(
        (record: { readonly start: ActivityStart; readonly ended: DateTime.Utc }) =>
          DateTime.isLessThanOrEqualTo(record.start.started, record.ended),
        {
          title: "Activity Record Order",
          description: "An activity never ends before it starts.",
          message: "Expected start.started to be no later than ended."
        }
      ),
      S.makeFilter(
        (record: { readonly generated: HashSet.HashSet<ContentHash>; readonly outcome: ActivityOutcome }) =>
          ActivityOutcome.is.Completed(record.outcome) || HashSet.isEmpty(record.generated),
        {
          title: "Failed Activity Generates Nothing",
          description: "A failed activity run generated no entity.",
          message: "Expected generated to be empty when outcome is failed."
        }
      )
    )
    .pipe($I.annotate("ActivityRecord", { description: "The completed record of one activity run." }))
) {}
export declare namespace ActivityRecord {
  /**
   * `ActivityRecord` as it is encoded.
   *
   * @see {@link ActivityRecord} for the schema that checks fields such as `id` and `start`
   * @category models
   */
  export interface Encoded {
    readonly id: `sha256:${string}`
    readonly start: {
      readonly operation: string
      readonly pin:
        | { readonly _tag: "Engine"; readonly engine: string; readonly edition: string }
        | { readonly _tag: "Model"; readonly model: string; readonly version: string }
      readonly used: readonly `sha256:${string}`[]
      readonly started: number
      readonly promptDigest?: `sha256:${string}`
    }
    readonly generated: readonly `sha256:${string}`[]
    readonly ended: number
    readonly outcome: "Completed" | "Failed"
  }
}

/**
 * Why an activity record failed verification.
 *
 * **Details**
 *
 * Why {@link verifyActivityRecord} refused a record.
 *
 * **Example** (Check a refusal reason)
 *
 * ```ts
 * import { ActivityRecordInvalidReason } from "@beep/jsonc/ActivityRecord"
 *
 * ActivityRecordInvalidReason.is.IdMismatch("IdMismatch") // => true
 * ```
 *
 * @see {@link ActivityRecordInvalidReason.Encoded} for the `"IdMismatch"` input for ActivityRecordInvalidReason
 * @category models
 */
export const ActivityRecordInvalidReason = LiteralKit(["IdMismatch"]).pipe(
  $I.annotate("ActivityRecordInvalidReason", { description: "Why an activity record failed verification." })
)

export type ActivityRecordInvalidReason = typeof ActivityRecordInvalidReason.Type
export declare namespace ActivityRecordInvalidReason {
  /**
   * `ActivityRecordInvalidReason` as it is encoded.
   *
   * @see {@link ActivityRecordInvalidReason} for the schema that checks the `"IdMismatch"` input for ActivityRecordInvalidReason
   * @category models
   */
  export type Encoded = "IdMismatch"
}

/**
 * An activity record whose id does not match its start.
 *
 * **Details**
 *
 * {@link verifyActivityRecord} reports a failed check using an {@link ActivityRecordInvalidReason}.
 *
 * **Example** (Build a refusal)
 *
 * ```ts
 * import { ActivityRecordInvalid } from "@beep/jsonc/ActivityRecord"
 *
 * ActivityRecordInvalid.make({ reason: "IdMismatch" }).reason // => "IdMismatch"
 * ```
 *
 * @see {@link ActivityRecordInvalid.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class ActivityRecordInvalid extends S.TaggedError<ActivityRecordInvalid, { readonly brand: unique symbol }>(
  $I.id("ActivityRecordInvalid")
)(
  "ActivityRecordInvalid",
  { reason: ActivityRecordInvalidReason },
  {
    description: "An activity record whose id does not match its start."
  }
) {}
export declare namespace ActivityRecordInvalid {
  /**
   * `ActivityRecordInvalid` as it is encoded.
   *
   * @see {@link ActivityRecordInvalid} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ActivityRecordInvalid"
    readonly reason: "IdMismatch"
  }
}

/**
 * Re-mint a record's id from its start and refuse it when the ids differ.
 *
 * **Example** (Verify a record)
 *
 * ```ts
 * import * as Digest from "effect/crypto/Digest"
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { IRI } from "@beep/iri/Iri"
 * import { ActivityRecord, verifyActivityRecord } from "@beep/jsonc/ActivityRecord"
 * import { ActivityPin, ActivityStart, mintActivityId } from "@beep/jsonc/ActivityStart"
 *
 * const start = ActivityStart.make({
 *   operation: IRI.make("https://example.org/ops/extract"),
 *   pin: ActivityPin.cases.Engine.make({ engine: "langextract", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty(),
 *   started: DateTime.makeUnsafe(0),
 * })
 *
 * const program = Effect.gen(function* () {
 *   const id = yield* mintActivityId(start)
 *   const record = ActivityRecord.make({
 *     id,
 *     start,
 *     generated: HashSet.empty(),
 *     ended: DateTime.makeUnsafe(5),
 *     outcome: "Completed",
 *   })
 *   return yield* verifyActivityRecord(record)
 * })
 *
 * const verified = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
 * verified.outcome // => "Completed"
 * ```
 *
 * @category programs
 */
export const verifyActivityRecord = Effect.fn("ActivityRecord.verify")(function* (
  record: ActivityRecord
): Effect.fn.Return<ActivityRecord, ActivityRecordInvalid | PreimageMintError, Digest.Digest> {
  const id = yield* mintActivityId(record.start)
  if (!Eq.equals(id, record.id)) return yield* ActivityRecordInvalid.make({ reason: "IdMismatch" })
  return record
})
