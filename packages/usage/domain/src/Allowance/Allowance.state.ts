/**
 * Where one organization's allowance of model calls is. Read as a namespace named `AllowanceState`:
 * `AllowanceState.State`, `AllowanceState.Counting`, `AllowanceState.guards.Counting`. Days are UTC midnights
 * in the model and signed epoch-day ordinals in stored state and events. The one thing not to break: a day's count is
 * kept until its closing is recorded (`Closed`), so a day's total is never lost to the first call of the next.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Num from "effect/Number"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { OrganizationId } from "@inventory/kernel/Ids"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

import { $I } from "../internal/identity.ts"

const epoch = DateTime.makeUnsafe(0)
const firstEpochDay = -100_000_000
const lastEpochDay = 100_000_000
const EpochDay = S.Int.check(S.isBetween({ minimum: firstEpochDay, maximum: lastEpochDay }))
const fromEpochDay = (day: number): DateTime.Utc => DateTime.addDuration(epoch, Duration.days(day))
const dayBounds = { minimum: fromEpochDay(firstEpochDay), maximum: fromEpochDay(lastEpochDay) }

/**
 * The UTC day containing the given UTC instant.
 *
 * @category converting
 */
export const dayOf = (at: DateTime.Utc): DateTime.Utc => DateTime.startOf(at, "day")

/**
 * The UTC day as a whole number of days since 1970-01-01.
 *
 * **Details**
 *
 * An encoded day decodes to UTC midnight.
 *
 * @see {@link UtcDay.Encoded} for the utc day supplied as a number
 * @category models
 */
export const UtcDay = EpochDay.pipe(
  S.decodeTo(
    S.DateTimeUtc.annotate({
      toCodecArbitrary: () =>
        S.link<DateTime.Utc>()(EpochDay, {
          decode: SchemaGetter.transform(fromEpochDay),
          encode: SchemaGetter.forbiddenEncoding
        })
    }).check(
      S.makeFilter((at) => DateTime.between(at, dayBounds) && DateTime.Equivalence(at, dayOf(at)), {
        expected: "a UTC midnight",
        representation: { id: "@inventory/usage-domain/UtcMidnight", payload: null }
      })
    ),
    SchemaTransformation.transform({
      decode: fromEpochDay,
      encode: (day) => DateTime.distance(epoch, day).pipe(Duration.toDays)
    })
  ),
  $I.annotate("UtcDay", { description: "The UTC day as a whole number of days since 1970-01-01." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type UtcDay = typeof UtcDay.Type

export declare namespace UtcDay {
  /**
   * A UTC midnight encoded as a signed number of days since the Unix epoch.
   *
   * @see {@link UtcDay} for the schema that checks the utc day supplied as a number
   * @category models
   */
  export type Encoded = number
}

const Status = LiteralKit(["Fresh", "Counting", "Closed"]).annotate({
  description: "Whether a call has been taken, and whether the day of the last one is closed"
})

/**
 * An allowance no call was taken from yet
 *
 * @see {@link Fresh.Encoded} for the `status` field
 * @category models
 */
export class Fresh extends S.Opaque<Fresh, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Fresh) }).pipe(
    $I.annotate("Fresh", { description: "An allowance no call was taken from yet" })
  )
) {}
export declare namespace Fresh {
  /**
   * An allowance with no call recorded, carrying the Fresh status.
   *
   * @see {@link Fresh} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: "Fresh"
  }
}

/**
 * The day of an allowance's last call and how many calls that day has taken
 *
 * **Details**
 *
 * A day that has passed is not reset: the next call names its own day and counts 1.
 *
 * @see {@link Counting.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Counting extends S.Opaque<Counting, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Counting),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization this allowance is" })),
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day of the last call, as days since 1970-01-01" })),
    taken: S.Int.pipe(S.annotateKey({ description: "How many calls that day has taken" }))
  }).pipe(
    $I.annotate("Counting", {
      description: "The day of an allowance's last call and how many calls that day has taken"
    })
  )
) {}
export declare namespace Counting {
  /**
   * The organization, encoded UTC day, and count stored after at least one call.
   *
   * @see {@link Counting} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Counting"
    readonly organizationId: OrganizationId.Encoded
    readonly day: UtcDay.Encoded
    readonly taken: number
  }
}

/**
 * The day of an allowance's last call, closed into the history, with the count it closed with
 *
 * **Details**
 *
 * The day's total is recorded (`DayClosed`) and kept here until the next call: a later day's first call counts 1, and
 * a call that still lands on the closed day (a clock behind it) opens it again, one more than it closed with, to be
 * closed again with its new total.
 *
 * @see {@link Closed.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Closed extends S.Opaque<Closed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Closed),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization this allowance is" })),
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day closed, as days since 1970-01-01" })),
    taken: S.Int.pipe(S.annotateKey({ description: "How many calls that day took when it was closed" }))
  }).pipe(
    $I.annotate("Closed", {
      description: "The day of an allowance's last call, closed into the history, with the count it closed with"
    })
  )
) {}
export declare namespace Closed {
  /**
   * The organization, encoded UTC day, and count stored once the day of the last call is closed.
   *
   * @see {@link Closed} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Closed"
    readonly organizationId: OrganizationId.Encoded
    readonly day: UtcDay.Encoded
    readonly taken: number
  }
}

/**
 * One organization's model calls: none yet, the day of the last and how many it took, or that day closed
 *
 * **Details**
 *
 * Where an organization's allowance is: no call taken yet, the day of its last call with how many it has taken that
 * day, or that day closed into the history with its total.
 *
 * @see {@link State.Encoded} for the input alternatives including `Fresh.Encoded` and `Counting.Encoded`
 * @category models
 */
export const State = Status.mapMembers(() => Tuple.make(Fresh, Counting, Closed)).pipe(
  $I.annotate("State", {
    description:
      "One organization's model calls: none yet, the day of the last and how many it took, or that day closed"
  }),
  S.toTaggedUnion("status")
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The fresh, counting or closed allowance distinguished by its status field.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Fresh.Encoded` and `Counting.Encoded`
   * @category models
   */
  export type Encoded = Fresh.Encoded | Counting.Encoded | Closed.Encoded
}
/**
 * The guards on `AllowanceState` used by commands, transitions and proofs.
 *
 * @category models
 */
export const { guards } = State

/** Preserve the guard name recorded in Usage.lock.json. */
const AllowanceState = State

/** A rule of every state of an allowance. */
type Invariant = (state: State) => boolean

/**
 * Never more than forty calls counted for one day, and a counted day has at least its first call.
 *
 * @category properties
 */
export const NeverMoreThanFortyInADay: Invariant = (s) =>
  AllowanceState.guards.Fresh(s) || Num.between(s.taken, { minimum: 1, maximum: dailyModelCalls })
