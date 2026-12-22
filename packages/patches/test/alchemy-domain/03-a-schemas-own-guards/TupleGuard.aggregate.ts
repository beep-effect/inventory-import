/** @packageDocumentation */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Marked, NotMarked } from "./Exact.aggregate.ts"

/**
 * Two integers, in order.
 *
 * @see {@link IntegerTuple.Encoded} for the pair of numeric inputs
 */
export const IntegerTuple = S.Tuple([
  S.Int.pipe(S.annotateKey({ description: "The first integer" })),
  S.Int.pipe(S.annotateKey({ description: "The second integer" }))
]).annotate({ identifier: "IntegerTuple", description: "A tuple of two integers" })
/** Two integers, in order. */
export type IntegerTuple = typeof IntegerTuple.Type
/** The tuple on the wire. */
export declare namespace IntegerTuple {
  /**
   * The input representation of `IntegerTuple`.
   *
   * @see {@link IntegerTuple} for the schema that checks the pair of numeric inputs
   * @category models
   */
  export type Encoded = readonly [number, number]
}

/** Ask the guard of a tuple of two integers. */
export class AskTuple extends Domain.Command("AskTuple", {
  input: { markId: S.String },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Ask the guard of a tuple with just one element. */
export class AskShortTuple extends Domain.Command("AskShortTuple", {
  input: { markId: S.String },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Ask the guard of a tuple with text in its second position. */
export class AskTextTuple extends Domain.Command("AskTextTuple", {
  input: { markId: S.String },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Records which tuple candidate the guard accepted. */
export class TupleGuard extends Domain.Aggregate("TupleGuard", {
  id: S.String,
  state: S.Struct({ which: S.String }),
  initial: { which: "" },
  invariants: {
    NothingIsMarkedByItsTuple: (mark) => mark.which !== "integer tuple",
    NothingIsMarkedByItsShortTuple: (mark) => mark.which !== "short tuple",
    NothingIsMarkedByItsTextTuple: (mark) => mark.which !== "text tuple"
  },
  commands: [AskTuple, AskShortTuple, AskTextTuple],
  keyOf: (cmd) => cmd.markId,
  decide: {
    AskTuple: () =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must model tuple length and element types. */ IntegerTuple
      )([1, 2])
        ? [Marked.make({ which: "integer tuple" })]
        : NotMarked.make({}),
    AskShortTuple: () =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must model tuple length and element types. */ IntegerTuple
      )([1])
        ? [Marked.make({ which: "short tuple" })]
        : NotMarked.make({}),
    AskTextTuple: () =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must model tuple length and element types. */ IntegerTuple
      )([1, "two"])
        ? [Marked.make({ which: "text tuple" })]
        : NotMarked.make({})
  },
  evolve: {
    Marked: (_mark, event) => ({ which: event.which })
  }
}) {}
