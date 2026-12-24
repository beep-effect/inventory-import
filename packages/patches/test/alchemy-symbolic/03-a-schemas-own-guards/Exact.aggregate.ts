/**
 * Guards the prover answers exactly where it once answered wrongly: a class told by its name, a whole number no
 * further from nought than 2^53 - 1, a key that must be written, and `Schema.Void`. Every event and rejection here
 * is built with `make`, which the prover reads as it reads `new`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/**
 * A safe integer
 *
 * **Details**
 *
 * The fixture checks `Number.isSafeInteger`.
 *
 * @see {@link Whole.Encoded} for the whole supplied as a number
 */
export const Whole = S.Finite.check(S.isInt()).annotate({ identifier: "Whole", description: "A safe integer" })
/** A whole number, as code holds it. */
export type Whole = typeof Whole.Type
/** `Whole` on the wire. */
export declare namespace Whole {
  /**
   * The input representation of `Whole`.
   *
   * @see {@link Whole} for the schema that checks the whole supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A pair whose required second part may be undefined
 *
 * @see {@link Pair.Encoded} for the input fields `first` and `second`
 */
export const Pair = S.Struct({
  first: S.Int.pipe(S.annotateKey({ description: "The first part of the pair" })),
  second: S.UndefinedOr(S.String).pipe(
    S.annotateKey({ description: "The required second part, even when its value is undefined" })
  )
}).annotate({
  identifier: "Pair",
  description: "A pair whose required second part may be undefined"
})
/** A pair, as code holds it. */
export type Pair = typeof Pair.Type
/** `Pair` on the wire. */
export declare namespace Pair {
  /**
   * The input representation of `Pair`.
   *
   * @see {@link Pair} for the schema that checks the input fields `first` and `second`
   * @category models
   */
  export type Encoded = { readonly first: number; readonly second: string | undefined }
}

/**
 * A pair whose second part may be omitted
 *
 * @see {@link OptionalPair.Encoded} for the input fields `first` and `second`
 * @see {@link Pair} for the version that requires the second key even when its value is undefined
 */
export class OptionalPair extends S.Opaque<OptionalPair, { readonly brand: unique symbol }>()(
  S.Struct({
    first: Pair.fields.first,
    second: S.String.pipe(S.optionalKey, S.annotateKey({ description: "The second part, when supplied" }))
  }).annotate({ identifier: "OptionalPair", description: "A pair whose second part may be omitted" })
) {}
/** `OptionalPair` on the wire. */
export declare namespace OptionalPair {
  /**
   * The input representation of `OptionalPair`.
   *
   * @see {@link OptionalPair} for the schema that checks the input fields `first` and `second`
   * @category models
   */
  export interface Encoded {
    readonly first: number
    readonly second?: string
  }
}

/**
 * Anything at all
 *
 * @see {@link Whatever.Encoded} for the `void` input
 */
export const Whatever = S.Void.annotate({ identifier: "Whatever", description: "Anything at all" })
/** Anything at all, as code holds it. */
export type Whatever = typeof Whatever.Type
/** `Whatever` on the wire. */
export declare namespace Whatever {
  /**
   * The input representation of `Whatever`.
   *
   * @see {@link Whatever} for the schema that checks the `void` input
   * @category models
   */
  export type Encoded = void
}

/** A command's guard said yes: which command. */
export class Marked extends Domain.Event("Marked", { which: S.String }) {}

/** A copy was made. */
export class Copied extends Domain.Event("Copied", { of: S.String }) {}

/** A copy was refused. It has the name of the event, and the library tells a class by its name. */
export class NotCopied extends Domain.Rejection("Copied", { of: S.String }) {}

/** The guard said no. */
export class NotMarked extends Domain.Rejection("NotMarked", {}) {}

/**
 * An event of a mark
 *
 * **Details**
 *
 * The `_tag` field distinguishes the events.
 *
 * @see {@link MarkEvent.Encoded} for the cases tagged `Marked` and `Copied`
 */
export const MarkEvent = S.Union([Marked, Copied]).pipe(
  S.annotate({ identifier: "MarkEvent", description: "An event of a mark" }),
  S.toTaggedUnion("_tag")
)
/** An event of a mark. */
export type MarkEvent = typeof MarkEvent.Type
/** `MarkEvent` on the wire. */
export declare namespace MarkEvent {
  /**
   * The input representation of `MarkEvent`.
   *
   * @see {@link MarkEvent} for the schema that checks the cases tagged `Marked` and `Copied`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Marked"; readonly which: string }
    | { readonly _tag: "Copied"; readonly of: string }
}

/** Asks the event's guard of a rejection with the event's name. */
export class AskName extends Domain.Command("AskName", {
  input: { markId: S.String },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks whether a number at or beyond the safe-integer limits, or a fraction, is whole. */
export class AskWhole extends Domain.Command("AskWhole", {
  input: { markId: S.String, part: S.Finite },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks a pair of an object with its second part left out. */
export class AskPair extends Domain.Command("AskPair", {
  input: { markId: S.String, first: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks whether a pair can explicitly hold undefined. */
export class AskWrittenPair extends Domain.Command("AskWrittenPair", {
  input: { markId: S.String, first: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Asks `Schema.Void` of a number. */
export class AskVoid extends Domain.Command("AskVoid", {
  input: { markId: S.String, first: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/**
 * What `AskWhole` answers of a part its guard took as whole: marked at and beyond each safe-integer limit and for a
 * fraction, which the guard should never have taken; refused otherwise.
 */
const markOfWhole = (part: number): ReadonlyArray<Marked> | NotMarked => {
  if (part > 9007199254740991) return [Marked.make({ which: "whole" })]
  if (part < -9007199254740991) return [Marked.make({ which: "negative" })]
  if (part === 9007199254740991) return [Marked.make({ which: "maximum" })]
  if (part === -9007199254740991) return [Marked.make({ which: "minimum" })]
  if (part > 0 && part < 1) return [Marked.make({ which: "fraction" })]
  return NotMarked.make({})
}

/** The last command whose guard marked it, or none. */
export class Exact extends Domain.Aggregate("Exact", {
  id: S.String,
  state: S.Struct({ which: S.String }),
  initial: { which: "" },
  invariants: {
    // Broken by the real code: the guard of `Copied` says yes to a rejection named "Copied".
    NothingIsMarkedByItsName: (mark) => mark.which !== "name",
    // Kept by the real code: no number past 2^53 - 1 is whole to `isInt`, written out or sent.
    NothingIsMarkedByItsWhole: (mark) => mark.which !== "whole",
    NothingIsMarkedByItsNegativeWhole: (mark) => mark.which !== "negative",
    NothingIsMarkedByItsFraction: (mark) => mark.which !== "fraction",
    NothingIsMarkedByItsLargeWhole: (mark) => mark.which !== "large",
    // Broken by the real code: both safe-integer endpoints pass the guard.
    NothingIsMarkedByItsMaximumWhole: (mark) => mark.which !== "maximum",
    NothingIsMarkedByItsMinimumWhole: (mark) => mark.which !== "minimum",
    // Kept: an object with its second part left out is no pair.
    NothingIsMarkedByItsPair: (mark) => mark.which !== "pair",
    // Broken: the same pair with its second part explicitly written is accepted.
    NothingIsMarkedByItsWrittenPair: (mark) => mark.which !== "written pair",
    // Kept: `Schema.Void` refuses nothing.
    NothingIsMarkedByItsVoid: (mark) => mark.which !== "void"
  },
  commands: [AskName, AskWhole, AskPair, AskWrittenPair, AskVoid],
  keyOf: (cmd: AskName | AskWhole | AskPair | AskWrittenPair | AskVoid) => cmd.markId,
  decide: {
    AskName: (_mark, cmd) =>
      MarkEvent.guards.Copied(NotCopied.make({ of: cmd.markId }))
        ? [Marked.make({ which: "name" })]
        : NotMarked.make({}),
    AskWhole: (_mark, cmd) => {
      if (
        S.is(
          /* schema-operation-proof: 03-a-schemas-own-guards the prover models safe-integer bounds through this guard. */ Whole
        )(9007199254740992)
      )
        return [Marked.make({ which: "large" })]
      if (
        !S.is(
          /* schema-operation-proof: 03-a-schemas-own-guards the prover models safe-integer bounds through this guard. */ Whole
        )(cmd.part)
      )
        return NotMarked.make({})
      return markOfWhole(cmd.part)
    },
    AskPair: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover distinguishes an omitted field from explicit undefined. */ Pair
      )({ first: cmd.first })
        ? [Marked.make({ which: "pair" })]
        : NotMarked.make({}),
    AskWrittenPair: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover distinguishes an omitted field from explicit undefined. */ Pair
      )({ first: cmd.first, second: undefined })
        ? [Marked.make({ which: "written pair" })]
        : NotMarked.make({}),
    AskVoid: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover must model the installed Void predicate. */ Whatever
      )(cmd.first)
        ? NotMarked.make({})
        : [Marked.make({ which: "void" })]
  },
  evolve: {
    Marked: (_mark, event) => ({ which: event.which })
  }
}) {}

/** Ask the guard of a pair whose optional second part was left out. */
export class AskOptionalPair extends Domain.Command("AskOptionalPair", {
  input: { markId: S.String, first: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Ask the same guard of a pair whose optional second part is a number. */
export class AskNumericSecond extends Domain.Command("AskNumericSecond", {
  input: { markId: S.String, first: S.Int },
  events: [Marked],
  rejects: [NotMarked]
}) {}

/** Records whether a guard accepts omission or a numeric value for an optional key. */
export class OptionalKey extends Domain.Aggregate("OptionalKey", {
  id: S.String,
  state: S.Struct({ which: S.String }),
  initial: { which: "" },
  invariants: {
    NothingIsMarkedByItsOptionalPair: (mark) => mark.which !== "optional pair",
    NothingIsMarkedByItsNumericSecond: (mark) => mark.which !== "numeric second"
  },
  commands: [AskOptionalPair, AskNumericSecond],
  keyOf: (cmd) => cmd.markId,
  decide: {
    AskOptionalPair: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover checks required fields and optional-key values separately. */ OptionalPair
      )({ first: cmd.first })
        ? [Marked.make({ which: "optional pair" })]
        : NotMarked.make({}),
    AskNumericSecond: (_mark, cmd) =>
      S.is(
        /* schema-operation-proof: 03-a-schemas-own-guards the prover checks required fields and optional-key values separately. */ OptionalPair
      )({ first: cmd.first, second: 2 })
        ? [Marked.make({ which: "numeric second" })]
        : NotMarked.make({})
  },
  evolve: {
    Marked: (_mark, event) => ({ which: event.which })
  }
}) {}
