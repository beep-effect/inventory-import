/**
 * Where one organization's allowance of model calls is. Read as a namespace named `AllowanceState`:
 * `AllowanceState.State`, `AllowanceState.Counting`, `AllowanceState.guards.Counting`. The day is held as a whole
 * number of days since 1970-01-01 UTC, never its date text: the prover has no order on text (trial 9 of research 07).
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

import { $I } from "../internal/identity.ts"
import { IdText } from "../values/IdText.value.ts"

/**
 * A UTC day, in milliseconds: the day number is the time divided by it, rounded down.
 *
 * @category constants
 * @since 0.0.0
 */
export const dayMs = Duration.toMillis(Duration.days(1))

/** The UTC day as a whole number of days since 1970-01-01. */
export const UtcDay = S.Int.pipe(
  $I.annotate("UtcDay", { description: "The UTC day as a whole number of days since 1970-01-01." })
)
/** The decoded UTC epoch day. */
export type UtcDay = typeof UtcDay.Type
/** The UTC epoch day on the wire. */
export declare namespace UtcDay {
  export type Encoded = number
}

/** The UTC day a time falls on, as whole days since 1970-01-01: the number the allowance counts against. */
export const dayOf = (at: DateTime.DateTime): UtcDay => Math.floor(DateTime.toEpochMillis(at) / dayMs)

const Status = LiteralKit(["Fresh", "Counting"]).annotate({ description: "Whether a call has been taken" })

/**
 * @category models
 * @since 0.0.0
 */
export class Fresh extends S.Opaque<Fresh, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag(Status.Enum.Fresh) }).pipe(
    $I.annotate("Fresh", { description: "An allowance no call was taken from yet" })
  )
) {}
/**
 * `Fresh` on the wire.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Fresh {
  export interface Encoded {
    readonly status: "Fresh"
  }
}

/**
 * **Details**
 *
 * A day that has passed is not reset: the next call names its own day and counts 1.
 *
 * @category models
 * @since 0.0.0
 */
export class Counting extends S.Opaque<Counting, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(Status.Enum.Counting),
    organizationId: IdText.pipe(S.annotateKey({ description: "The organization this allowance is" })),
    day: UtcDay.pipe(S.annotateKey({ description: "The UTC day of the last call, as days since 1970-01-01" })),
    taken: S.Int.pipe(S.annotateKey({ description: "How many calls that day has taken" }))
  }).pipe(
    $I.annotate("Counting", {
      description: "The day of an allowance's last call and how many calls that day has taken"
    })
  )
) {}
/**
 * `Counting` on the wire.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Counting {
  export interface Encoded {
    readonly status: "Counting"
    readonly organizationId: IdText.Encoded
    readonly day: UtcDay.Encoded
    readonly taken: number
  }
}

/**
 * **Details**
 *
 * Where an organization's allowance is: no call taken yet, or the day of its last call with how many it has taken
 * that day.
 *
 * @category models
 * @since 0.0.0
 */
export const State = Status.mapMembers(() => Tuple.make(Fresh, Counting)).pipe(
  $I.annotate("State", {
    description: "One organization's model calls: none yet, or the day of the last and how many it took"
  }),
  S.toTaggedUnion("status")
)
/**
 * The decoded value of `State`: `Fresh` or `Counting`, told apart by `status`.
 *
 * @category models
 * @since 0.0.0
 */
export type State = typeof State.Type
/**
 * `State` on the wire: `Fresh` or `Counting`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace State {
  export type Encoded = Fresh.Encoded | Counting.Encoded
}
/**
 * The guards, the cases and `isAnyOf` of `State`: the file read as a namespace reads as the state does.
 *
 * @category models
 * @since 0.0.0
 */
export const { guards, cases, isAnyOf } = State

/** Preserve the guard name recorded in Usage.lock.json. */
const AllowanceState = State

/** A rule of every state of an allowance. */
type Invariant = (state: State) => boolean

/**
 * Never more than forty calls counted for one day, and a counted day has at least its first call.
 *
 * @category rules
 * @since 0.0.0
 */
export const NeverMoreThanFortyInADay: Invariant = (s) =>
  AllowanceState.guards.Fresh(s) || (s.taken >= 1 && s.taken <= dailyModelCalls)
