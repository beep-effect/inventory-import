/**
 * A meter whose marks start from a default that is a list. The prover reads a default that is a number, a text, a
 * truth or `null`, and has to say so of any other: a rule that rests on it is not proved.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/**
 * The marks recorded by the meter and the starting steps
 *
 * **Details**
 *
 * The meter starts with no marks.
 *
 * @see {@link Marks.Encoded} for the input fields `marks` and `steps`
 */
export const Marks = S.Struct({
  marks: S.Array(S.Int).pipe(
    S.annotateKey({ description: "The marks recorded by the meter" }),
    S.withConstructorDefault(Effect.succeed([]))
  ),
  steps: S.Int.pipe(S.annotateKey({ description: "The steps used to start the meter" }))
}).annotate({ identifier: "Marks", description: "The marks recorded by the meter and the starting steps" })
/** The marks a meter holds, as code holds them. */
export type Marks = typeof Marks.Type
/** `Marks` on the wire. */
export declare namespace Marks {
  /**
   * The input representation of `Marks`.
   *
   * @see {@link Marks} for the schema that checks the input fields `marks` and `steps`
   * @category models
   */
  export type Encoded = { readonly marks: ReadonlyArray<number>; readonly steps: number }
}

/** A listed meter was started. */
export class Listed extends Domain.Event("Listed", { steps: S.Int }) {}

/** Start a listed meter. */
export class List extends Domain.Command("List", { input: { meterId: S.String, steps: S.Int }, events: [Listed] }) {}

/** One listed meter. */
export class ListedMeter extends Domain.Aggregate("ListedMeter", {
  id: S.String,
  state: Marks,
  initial: Marks.make({ steps: 0 }),
  transitions: {
    AListedMeterHoldsNoMark: ({ after }) => A.isReadonlyArrayEmpty(after.marks)
  },
  commands: [List],
  keyOf: (cmd) => cmd.meterId,
  decide: { List: (_meter, cmd) => [Listed.make({ steps: cmd.steps })] },
  evolve: { Listed: (_meter, event) => Marks.make({ steps: event.steps }) }
}) {}
