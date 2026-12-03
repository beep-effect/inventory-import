/**
 * Every change to an import's review has a number the import itself gives, one higher each time, so no two changes
 * ever share one and no sender's id has to be trusted to be unique.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "../internal/identity.ts"

/** A change named by its number, or 0 for none. */
export const Change = S.Int.pipe($I.annotate("Change", { description: "A change of an import's review, named by its number; 0 for none" }))
/** The decoded value of `Change`. */
export type Change = typeof Change.Type
/** `Change` on the wire. */
export declare namespace Change {
  export type Encoded = number
}

/** A change that names one: changes are numbered from 1. */
const ChangeFromOne = Change.check(S.isGreaterThanOrEqualTo(1))

/**
 * The change of the decision a row holds after an act, or none: read from its number, where 0 is none, and written
 * back as the same number.
 *
 * **Details**
 *
 * A change is numbered from 1, so 0 can only mean that the row holds no decision. The stored and sent `holds` keeps
 * its number; the decoded side is an `Option` (step 9 of schema-and-unions, family D).
 */
export const HeldChange = S.Union([
  // 0 reads as none: only `None` is an `Option` of nothing, so encoding writes 0 for it and for nothing else.
  S.Literal(0).pipe(
    S.decodeTo(S.Option(S.Never), {
      decode: SchemaGetter.transform(() => O.none()),
      encode: SchemaGetter.transform((): 0 => 0)
    })
  ),
  ChangeFromOne.pipe(
    S.decodeTo(S.Option(ChangeFromOne), {
      decode: SchemaGetter.transform(O.some),
      encode: SchemaGetter.transformOptional(O.flatten)
    })
  )
]).pipe($I.annotate("HeldChange", { description: "The change of the decision a row holds, or none: 0 on the wire" }))
/** The decoded value of `HeldChange`. */
export type HeldChange = typeof HeldChange.Type
/** `HeldChange` on the wire: the change's number, 0 for none. */
export declare namespace HeldChange {
  export type Encoded = number
}
