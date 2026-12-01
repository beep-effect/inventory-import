/**
 * What the person decided about one row of a review, as the region holds it and as a saved draft stores it. The one
 * thing not to break: the stored form is the flag object drafts have always held (`{ out?, kept?, accepted?,
 * reverted?, edits? }`), so a draft saved by an older build still restores; only the decoded side is a tagged union.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "./internal/identity.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * A row's id as the caller gives it ("row-56"). Plain bounded text, not a brand: the region keys its maps and its
 * props by the ids the screen hands it.
 *
 * @category schemas
 */
export const RowKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("RowKey", { description: "A row's id as the screen gives it", examples: ["row-56"] })
)

/**
 * The decoded value of `RowKey`.
 *
 * @category models
 */
export type RowKey = typeof RowKey.Type
/**
 * `RowKey` as it is stored.
 *
 * @category models
 */
export declare namespace RowKey {
  export type Encoded = string
}

/**
 * A column's id as the caller gives it ("unitCost").
 *
 * @category schemas
 */
export const ColumnKey = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annoteSchema("ColumnKey", { description: "A column's id as the screen gives it", examples: ["unitCost"] })
)

/**
 * The decoded value of `ColumnKey`.
 *
 * @category models
 */
export type ColumnKey = typeof ColumnKey.Type
/**
 * `ColumnKey` as it is stored.
 *
 * @category models
 */
export declare namespace ColumnKey {
  export type Encoded = string
}

/**
 * A value the person typed, as text: at most a spreadsheet cell's 32,767 characters.
 *
 * @category schemas
 */
export const CellText = S.String.check(S.isMaxLength(32767)).pipe(
  $I.annoteSchema("CellText", { description: "A value the person typed, as text" })
)

/**
 * The decoded value of `CellText`.
 *
 * @category models
 */
export type CellText = typeof CellText.Type
/**
 * `CellText` as it is stored.
 *
 * @category models
 */
export declare namespace CellText {
  export type Encoded = string
}

/**
 * Where a row stands by the person's own word: open (nothing said), kept over the rows that share its key, or left
 * out. A left-out row remembers whether it had been kept, so putting it back returns it to "kept".
 *
 * @category schemas
 */
export const RowPlaceKind = LiteralKit(["open", "kept", "leftOut"]).pipe(
  $I.annoteSchema("RowPlaceKind", { description: "open, kept over its rivals, or left out" })
)

/**
 * The decoded value of `RowPlaceKind`.
 *
 * @category models
 */
export type RowPlaceKind = typeof RowPlaceKind.Type
/**
 * `RowPlaceKind` as it is stored.
 *
 * @category models
 */
export declare namespace RowPlaceKind {
  export type Encoded = "open" | "kept" | "leftOut"
}

class Open extends S.Opaque<Open, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("open") }).pipe($I.annoteSchema("Open", { description: "The person has not placed the row" }))
) {}

class Kept extends S.Opaque<Kept, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("kept") }).pipe(
    $I.annoteSchema("Kept", { description: "Kept over the other rows that share its key" })
  )
) {}

class LeftOut extends S.Opaque<LeftOut, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("leftOut"),
    wasKept: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row had been kept before it was left out: putting it back keeps it" })
    )
  }).pipe($I.annoteSchema("LeftOut", { description: "Left out by the person" }))
) {}

/**
 * Where a row stands by the person's own word. Branch with `RowPlace.match`.
 *
 * @category schemas
 */
export const RowPlace = RowPlaceKind.mapMembers(() => Tuple.make(Open, Kept, LeftOut)).pipe(
  S.toTaggedUnion("kind"),
  $I.annoteSchema("RowPlace", { description: "Where a row stands by the person's own word" })
)

/**
 * The decoded value of `RowPlace`.
 *
 * @category models
 */
export type RowPlace = typeof RowPlace.Type
/**
 * Each case of `RowPlace`, and `RowPlace` as it is stored.
 *
 * @category models
 */
export declare namespace RowPlace {
  /** Nothing said about the row's place. */
  export type Open = Extract<RowPlace, { readonly kind: "open" }>
  /** Kept over its rivals. */
  export type Kept = Extract<RowPlace, { readonly kind: "kept" }>
  /** Left out by the person. */
  export type LeftOut = Extract<RowPlace, { readonly kind: "leftOut" }>
  export type Encoded = Open.Encoded | Kept.Encoded | LeftOut.Encoded
  export namespace Open {
    export interface Encoded {
      readonly kind: "open"
    }
  }
  export namespace Kept {
    export interface Encoded {
      readonly kind: "kept"
    }
  }
  export namespace LeftOut {
    export interface Encoded {
      readonly kind: "leftOut"
      readonly wasKept: boolean
    }
  }
}

/** Nothing said about the row's place. */
export const open: RowPlace = Open.make({ kind: "open" })
/** Kept over its rivals. */
export const kept: RowPlace = Kept.make({ kind: "kept" })
/** Left out; `wasKept` remembers a keep made before. */
export const leftOut = (wasKept: boolean): RowPlace => LeftOut.make({ kind: "leftOut", wasKept })

/**
 * The place a row returns to when it is put back: kept when it had been kept, otherwise open; a row that is not left
 * out stays where it is.
 *
 * @example putBack(leftOut(true)).kind // "kept"
 */
export const putBack: (place: RowPlace) => RowPlace = RowPlace.match({
  open: identity<RowPlace>,
  kept: identity<RowPlace>,
  leftOut: (place) => (place.wasKept ? kept : open)
})

/** True when the row is left out. */
export const isLeftOut = RowPlace.isAnyOf(["leftOut"])

/** True when the row is kept now or remembers a keep from before it was left out. */
export const remembersKeep: (place: RowPlace) => boolean = RowPlace.match({
  open: () => false,
  kept: () => true,
  leftOut: (place) => place.wasKept
})

/** True when the row is kept over its rivals (and not left out). */
export const isKept = RowPlace.isAnyOf(["kept"])

/**
 * What the person decided about one row: its place, the fixes they accepted or undid by column, and the values they
 * typed by column. Built with `ReviewDecision.make`; every part but none starts empty.
 *
 * @category schemas
 */
export class ReviewDecision extends S.Opaque<ReviewDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    place: RowPlace.pipe(
      S.annotateKey({ description: "Where the row stands by the person's own word" }),
      S.withConstructorDefault(Effect.succeed(open))
    ),
    accepted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose proposed fix the person accepted" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    reverted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose applied fix the person undid" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    edits: S.Record(ColumnKey, CellText).pipe(
      S.annotateKey({ description: "Values the person typed, by column" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe($I.annoteSchema("ReviewDecision", { description: "What the person decided about one row" }))
) {
  /** True when the decision says nothing: open, nothing accepted, undone or typed. */
  static readonly isEmpty = (decision: ReviewDecision): boolean =>
    RowPlace.guards.open(decision.place) &&
    A.isReadonlyArrayEmpty(decision.accepted) &&
    A.isReadonlyArrayEmpty(decision.reverted) &&
    R.isEmptyRecord(decision.edits)

  /** Whether the person has said anything about the row: proposals and group actions leave such rows alone. */
  static readonly decidedByPerson = (decision: O.Option<ReviewDecision>): boolean =>
    O.exists(decision, (decision) => !ReviewDecision.isEmpty(decision))

  /** A keep, leave-out or typed value protects a rival from being left out by another row's keep. */
  static readonly protectsRival = (decision: O.Option<ReviewDecision>): boolean =>
    O.exists(decision, (d) => isKept(d.place) || isLeftOut(d.place) || !R.isEmptyRecord(d.edits))
}
/**
 * `ReviewDecision` as it is stored.
 *
 * @category models
 */
export declare namespace ReviewDecision {
  export interface Encoded {
    readonly place: RowPlace.Encoded
    readonly accepted: ReadonlyArray<ColumnKey.Encoded>
    readonly reverted: ReadonlyArray<ColumnKey.Encoded>
    readonly edits: { readonly [column: string]: CellText.Encoded }
  }
}

type FlagsParts = Pick<DecisionFlags, "out" | "kept" | "accepted" | "reverted" | "edits">

const isSet = (value: boolean): boolean => value

const hasColumns = A.isReadonlyArrayNonEmpty

const hasEdits = (edits: ReviewDecision.Encoded["edits"]): boolean => !R.isEmptyRecord(edits)

/**
 * A decision as drafts have always stored it: flags and lists whose keys are left out when they say nothing.
 * `{ out: true, kept: true }` is a kept row the person then left out.
 *
 * @category schemas
 */
export class DecisionFlags extends S.Opaque<DecisionFlags, { readonly brand: unique symbol }>()(
  S.Struct({
    out: S.Boolean.pipe(
      S.annotateKey({ description: "True: left out" }),
      S.optionalKey,
      S.decodeTo(S.Boolean, {
        decode: SchemaGetter.withDefault(Effect.succeed(false)),
        encode: SchemaGetter.transformOptional(O.filter(isSet))
      }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    kept: S.Boolean.pipe(
      S.annotateKey({ description: "True: kept over its rivals (or before being left out)" }),
      S.optionalKey,
      S.decodeTo(S.Boolean, {
        decode: SchemaGetter.withDefault(Effect.succeed(false)),
        encode: SchemaGetter.transformOptional(O.filter(isSet))
      }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    accepted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose fix was accepted" }),
      S.optionalKey,
      S.decodeTo(S.Array(ColumnKey), {
        decode: SchemaGetter.withDefault<ReadonlyArray<string>>(Effect.succeed([])),
        encode: SchemaGetter.transformOptional(O.filter(hasColumns))
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    reverted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose fix was undone" }),
      S.optionalKey,
      S.decodeTo(S.Array(ColumnKey), {
        decode: SchemaGetter.withDefault<ReadonlyArray<string>>(Effect.succeed([])),
        encode: SchemaGetter.transformOptional(O.filter(hasColumns))
      }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    edits: S.Record(ColumnKey, CellText).pipe(
      S.annotateKey({ description: "Values typed, by column" }),
      S.optionalKey,
      S.decodeTo(S.Record(ColumnKey, CellText), {
        decode: SchemaGetter.withDefault(Effect.succeed({})),
        encode: SchemaGetter.transformOptional(O.filter(hasEdits))
      }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe($I.annoteSchema("DecisionFlags", { description: "A decision as drafts store it" }))
) {
  /** Projects the stored flags while keeping each empty field absent. */
  static readonly omitEmpty = (flags: FlagsParts): DecisionFlags.Encoded => ({
    ...(isSet(flags.out) ? { out: flags.out } : {}),
    ...(isSet(flags.kept) ? { kept: flags.kept } : {}),
    ...(hasColumns(flags.accepted) ? { accepted: flags.accepted } : {}),
    ...(hasColumns(flags.reverted) ? { reverted: flags.reverted } : {}),
    ...(hasEdits(flags.edits) ? { edits: flags.edits } : {})
  })
}

/**
 * The stored form of a decision: each part that says nothing is left out.
 *
 * @category models
 */
export declare namespace DecisionFlags {
  export interface Encoded {
    readonly out?: boolean
    readonly kept?: boolean
    readonly accepted?: ReadonlyArray<ColumnKey.Encoded>
    readonly reverted?: ReadonlyArray<ColumnKey.Encoded>
    readonly edits?: { readonly [column: string]: CellText.Encoded }
  }
}

const placeFromFlags = (flags: Pick<DecisionFlags, "out" | "kept">): RowPlace =>
  flags.out === true ? leftOut(flags.kept === true) : flags.kept === true ? kept : open

const flagsFromDecision = ({ place, accepted, reverted, edits }: ReviewDecision.Encoded): FlagsParts => ({
  out: RowPlace.guards.leftOut(place),
  // Kept now, or left out after a keep: putting it back keeps it.
  kept: RowPlace.guards.kept(place) || (RowPlace.guards.leftOut(place) && place.wasKept),
  accepted,
  reverted,
  edits
})

const decisionFromFlags = ({ out, kept, accepted, reverted, edits }: DecisionFlags): ReviewDecision.Encoded => ({
  place: placeFromFlags({ out, kept }),
  accepted,
  reverted,
  edits
})

/** The flags of a decision: the stored form, every empty part left out. */
export const toFlags = (decision: ReviewDecision.Encoded): DecisionFlags.Encoded =>
  DecisionFlags.omitEmpty(flagsFromDecision(decision))

/** The decision stored flags say. */
export const fromFlags = (flags: DecisionFlags): ReviewDecision => ReviewDecision.make(decisionFromFlags(flags))

/**
 * A decision read from and written to its stored flags: the codec a saved draft uses.
 *
 * @category schemas
 */
export const ReviewDecisionFromFlags = DecisionFlags.pipe(
  S.decodeTo(
    ReviewDecision,
    SchemaTransformation.transform({
      decode: decisionFromFlags,
      encode: (decision) => DecisionFlags.make(flagsFromDecision(decision), { disableChecks: true })
    })
  ),
  $I.annoteSchema("ReviewDecisionFromFlags", { description: "A decision, stored as the flags drafts hold" })
)

/**
 * The decoded value of `ReviewDecisionFromFlags`: a decision.
 *
 * @category models
 */
export type ReviewDecisionFromFlags = typeof ReviewDecisionFromFlags.Type
/**
 * `ReviewDecisionFromFlags` as it is stored: the decision's flags.
 *
 * @category models
 */
export declare namespace ReviewDecisionFromFlags {
  export type Encoded = DecisionFlags.Encoded
}
