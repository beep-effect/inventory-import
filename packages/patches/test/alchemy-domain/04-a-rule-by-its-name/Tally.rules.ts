/**
 * The rules of a tally, each in a file of its own and named: the aggregates beside this one list them by name.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

/**
 * The count held by a tally.
 *
 * @see {@link TallyState.Encoded} for the input field `count`
 */
export class TallyState extends S.Opaque<TallyState, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Int.pipe(S.annotateKey({ description: "The current count" }), S.withConstructorDefault(Effect.succeed(0)))
  }).annotate({ identifier: "TallyState", description: "The count held by a tally" })
) {}
/** `TallyState` on the wire. */
export declare namespace TallyState {
  /**
   * The input representation of `TallyState`.
   *
   * @see {@link TallyState} for the schema that checks the input field `count`
   * @category models
   */
  export interface Encoded {
    readonly count: number
  }
}

/** One step of a tally: the states around a command. */
type Step = { readonly before: TallyState; readonly after: TallyState }

/** A count is never below zero. */
export const ACountIsNeverNegative: (tally: TallyState) => boolean = (tally) => tally.count >= 0

/** A count never falls. */
export const ACountNeverFalls: (step: Step) => boolean = ({ before, after }) => after.count >= before.count

/** A count never falls by more than one: less than `ACountNeverFalls` says. */
export const ACountFallsByOneAtMost: (step: Step) => boolean = ({ before, after }) => after.count >= before.count - 1

/** A count is never below minus one: less than `ACountIsNeverNegative` says. */
export const ACountIsNeverBelowMinusOne: (tally: TallyState) => boolean = (tally) => tally.count >= -1
