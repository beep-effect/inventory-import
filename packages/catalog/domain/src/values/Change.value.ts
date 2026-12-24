/**
 * Every change to an import's review has a number the import itself gives, one higher each time, so no two changes
 * ever share one and no sender's id has to be trusted to be unique.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * A change of an import's review, named by its number; 0 for none
 *
 * **Details**
 *
 * A `Level`'s `change` also uses -1 for a level let go.
 *
 * @see {@link Change.Encoded} for the change supplied as a number
 * @category models
 */
export const Change = S.Int.pipe(
  $I.annotate("Change", { description: "A change of an import's review, named by its number; 0 for none" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Change = typeof Change.Type
export declare namespace Change {
  /**
   * The `Change` shape as it is encoded.
   *
   * @see {@link Change} for the schema that checks the change supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The earlier change a redo repeats, if any.
 *
 * **Details**
 *
 * A missing or undefined input key means no redo. Encoding omits the key when the change is absent.
 *
 * @see {@link RedoneChange.Encoded} for the input alternatives `number` and `undefined`
 * @see {@link Change} for the numbering of a recorded change
 * @category models
 */
export const RedoneChange = Change.pipe(
  S.annotateKey({ description: "The undone change this act redoes" }),
  S.OptionFromOptional,
  S.withConstructorDefault(Effect.succeedNone),
  $I.annotate("RedoneChange", { description: "The earlier change a redo repeats, if any." })
)
export type RedoneChange = typeof RedoneChange.Type
export declare namespace RedoneChange {
  /**
   * The optional change number on the wire.
   *
   * @see {@link RedoneChange} for the schema that distinguishes the cases `number` and `undefined`
   * @category models
   */
  export type Encoded = number | undefined
}

/** A change that names one: changes are numbered from 1. */
const ChangeFromOne = Change.check(S.isGreaterThanOrEqualTo(1))

/**
 * The change of the decision a row holds, or none: 0 on the wire
 *
 * **Details**
 *
 * The change of the decision a row holds after an act, or none: read from its number, where 0 is none, and written
 * back as the same number.
 *
 * A change is numbered from 1, so 0 can only mean that the row holds no decision. The stored and sent `holds` keeps its
 * number; the decoded side is an `Option`.
 *
 * @see {@link HeldChange.Encoded} for the held change supplied as a number
 * @category models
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
]).pipe(
  $I.annotate("HeldChange", { description: "The change of the decision a row holds, or none: 0 on the wire" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type HeldChange = typeof HeldChange.Type
export declare namespace HeldChange {
  /**
   * The `HeldChange` shape as it is encoded.
   *
   * @see {@link HeldChange} for the schema that checks the held change supplied as a number
   * @category models
   */
  export type Encoded = number
}
