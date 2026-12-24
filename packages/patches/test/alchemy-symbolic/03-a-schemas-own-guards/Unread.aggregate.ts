/**
 * Five guards the prover cannot answer exactly, each asked by its own command. It has to say so of each: a rule that
 * rests on the answer is "not supported", never proved. Each was once read wrongly, and a false rule proved by it.
 *
 * @packageDocumentation
 */

import { constFalse, constTrue } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * A numeric union with an integer check on the union itself
 *
 * **Details**
 *
 * A whole number, said as a check on a union: a check the prover applies to a number only, not to a union.
 *
 * @see {@link WholeOrOne.Encoded} for the whole or one supplied as a number
 */
export const WholeOrOne = S.Union([S.Finite, S.Literal(1)])
  .check(S.isInt())
  .annotate({ identifier: "WholeOrOne", description: "A numeric union with an integer check on the union itself" })
/** A whole number, as code holds it. */
export type WholeOrOne = typeof WholeOrOne.Type
/** `WholeOrOne` on the wire. */
export declare namespace WholeOrOne {
  /**
   * The input representation of `WholeOrOne`.
   *
   * @see {@link WholeOrOne} for the schema that checks the whole or one supplied as a number
   * @category models
   */
  export type Encoded = number
}

const Size = LiteralKit([1, 2]).annotate({ identifier: "Size", description: "The numeric size discriminator" })

/**
 * A held value with a numeric size discriminator
 *
 * **Details**
 *
 * A union told by a number. The library finds a case by the text the number turns into; the prover reads
 * text only.
 *
 * @see {@link Sized.Encoded} for the `One.Encoded | Two.Encoded` input
 */
export const Sized = Size.mapMembers(([one, two]) =>
  Tuple.make(S.Struct({ size: one, held: S.Int }), S.Struct({ size: two, held: S.Int }))
).pipe(
  S.annotate({ identifier: "Sized", description: "A held value with a numeric size discriminator" }),
  S.toTaggedUnion("size")
)
/** A union told by a number, as code holds it. */
export type Sized = typeof Sized.Type
/** Each case of `Sized`, and `Sized` on the wire. */
export declare namespace Sized {
  export type One = Extract<Sized, { readonly size: 1 }>
  export type Two = Extract<Sized, { readonly size: 2 }>
  /**
   * The input representation of `Sized`.
   *
   * @see {@link Sized} for the schema that checks the `One.Encoded | Two.Encoded` input
   * @category models
   */
  export type Encoded = One.Encoded | Two.Encoded
  export namespace One {
    export type Encoded = { readonly size: 1; readonly held: number }
  }
  export namespace Two {
    export type Encoded = { readonly size: 2; readonly held: number }
  }
}

/**
 * The largest number below one
 *
 * **Details**
 *
 * The largest number below one. A division JavaScript rounds can be it where the exact quotient is not.
 *
 * @see {@link JustBelowOne.Encoded} for the `0.9999999999999999` input
 */
export const JustBelowOne = S.Literal(0.9999999999999999).annotate({
  identifier: "JustBelowOne",
  description: "The largest number below one"
})
/** The largest number below one, as code holds it. */
export type JustBelowOne = typeof JustBelowOne.Type
/** `JustBelowOne` on the wire. */
export declare namespace JustBelowOne {
  /**
   * The input representation of `JustBelowOne`.
   *
   * @see {@link JustBelowOne} for the schema that checks the `0.9999999999999999` input
   * @category models
   */
  export type Encoded = 0.9999999999999999
}

/**
 * A struct with no required keys
 *
 * **Details**
 *
 * A struct with no key: it allows a list, as it allows everything but `null` and `undefined`.
 *
 * @see {@link Anything.Encoded} for the input shape with no required keys
 */
export const Anything = S.Struct({}).annotate({ identifier: "Anything", description: "A struct with no required keys" })
/** Anything but `null` and `undefined`, as code holds it. */
export type Anything = typeof Anything.Type
/** `Anything` on the wire. */
export declare namespace Anything {
  /**
   * The input representation of `Anything`.
   *
   * @see {@link Anything} for the schema that checks the input shape with no required keys
   * @category models
   */
  export type Encoded = {}
}

/** A command's guard said yes or no: which command. */
class Marked extends Domain.Event("Marked", { which: S.String }) {}

/** The guard said the other thing. */
class NotMarked extends Domain.Rejection("NotMarked", {}) {}

/** Asks a check on a union of a number that need not be whole. */
export class AskUnion extends Domain.Command("AskUnion", {
  input: { markId: S.String, part: S.Finite },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks a union told by a number which case a value is. */
export class AskSize extends Domain.Command("AskSize", {
  input: { markId: S.String, size: Size },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks a union told by a number whether a value is one of some cases. */
export class AskEither extends Domain.Command("AskEither", {
  input: { markId: S.String, size: Size },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks whether a division is a literal. */
export class AskShare extends Domain.Command("AskShare", {
  input: { markId: S.String, of: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks a struct with no key of a list. */
export class AskList extends Domain.Command("AskList", {
  input: { markId: S.String, list: S.Array(S.Int) },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** The last command whose guard marked it, or none. */
export class Mark extends Domain.Aggregate("Mark", {
  id: S.String,
  state: S.Struct({ which: S.String }),
  initial: { which: "" },
  invariants: {
    // Each is false of the real code: a half is no whole number, size 1 is a case, the rounded quotient is the
    // literal, and a list is allowed. Proving any of them is the fault this file is here to catch.
    NothingIsMarkedByItsUnion: (mark) => mark.which !== "union",
    NothingIsMarkedByItsSize: (mark) => mark.which !== "size",
    NothingIsMarkedByEither: (mark) => mark.which !== "either",
    NothingIsMarkedByItsShare: (mark) => mark.which !== "share",
    NothingIsMarkedByItsList: (mark) => mark.which !== "list"
  },
  commands: [AskUnion, AskSize, AskEither, AskShare, AskList],
  keyOf: (cmd: AskUnion | AskSize | AskEither | AskShare | AskList) => cmd.markId,
  decide: {
    AskUnion: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must refuse an unsupported union guard. */ WholeOrOne
      )(cmd.part)
        ? NotMarked.make({})
        : [Marked.make({ which: "union" })],
    AskSize: (_mark, cmd) =>
      Sized.matchOrElse({ size: cmd.size, held: 0 }, { 1: constTrue }, constFalse)
        ? [Marked.make({ which: "size" })]
        : NotMarked.make({}),
    AskEither: (_mark, cmd) =>
      Sized.isAnyOf([1])({ size: cmd.size, held: 0 }) ? [Marked.make({ which: "either" })] : NotMarked.make({}),
    AskShare: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must refuse an inexact rounded arithmetic guard. */ JustBelowOne
      )(cmd.of / 9007199254740991)
        ? [Marked.make({ which: "share" })]
        : NotMarked.make({}),
    AskList: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must refuse a guard over an unsupported list. */ Anything
      )(cmd.list)
        ? [Marked.make({ which: "list" })]
        : NotMarked.make({})
  },
  evolve: {
    Marked: (_mark, event) => ({ which: event.which })
  }
}) {}
