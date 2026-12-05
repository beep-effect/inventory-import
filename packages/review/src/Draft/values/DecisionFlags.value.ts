/**
 * A decision as drafts have always stored it: flags and lists whose keys are left out when they say nothing, and the
 * two conversions between them and a decision. The one thing not to break: a draft saved by an older build still
 * restores. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"
import { ColumnKey } from "./ColumnKey.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowPlace, kept, leftOut, open } from "./RowPlace.value.ts"

type FlagsParts = Pick<DecisionFlags, "out" | "kept" | "accepted" | "reverted" | "edits">

const isSet = (value: boolean): boolean => value

const hasColumns = A.isReadonlyArrayNonEmpty

const hasEdits = (edits: ReviewDecision.Encoded["edits"]): boolean => !R.isEmptyRecord(edits)

/**
 * A decision as drafts store it
 *
 * **Details**
 *
 * A decision as drafts have always stored it: flags and lists whose keys are left out when they say nothing.
 * `{ out: true, kept: true }` is a kept row the person then left out.
 *
 * The stored form of a decision: each part that says nothing is left out.
 *
 * @category models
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
  }).pipe($I.annotate("DecisionFlags", { description: "A decision as drafts store it" }))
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

export declare namespace DecisionFlags {
  /**
   * The encoded form accepted by the `DecisionFlags` schema.
   *
   * @category models
   */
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

/**
 * The flags of a decision, every part of it, before the empty ones are left out.
 *
 * @category converting
 */
export const flagsFromDecision = ({ place, accepted, reverted, edits }: ReviewDecision.Encoded): FlagsParts => ({
  out: RowPlace.guards.LeftOut(place),
  // Kept now, or left out after a keep: putting it back keeps it.
  kept: RowPlace.guards.Kept(place) || (RowPlace.guards.LeftOut(place) && place.wasKept),
  accepted,
  reverted,
  edits
})

/**
 * The decision stored flags say, as it is encoded.
 *
 * @category converting
 */
export const decisionFromFlags = ({ out, kept, accepted, reverted, edits }: DecisionFlags): ReviewDecision.Encoded => ({
  place: placeFromFlags({ out, kept }),
  accepted,
  reverted,
  edits
})

/**
 * The flags of a decision: the stored form, every empty part left out.
 *
 * @category converting
 */
export const toFlags = (decision: ReviewDecision.Encoded): DecisionFlags.Encoded =>
  DecisionFlags.omitEmpty(flagsFromDecision(decision))

/**
 * The decision stored flags say.
 *
 * @category converting
 */
export const fromFlags = (flags: DecisionFlags): ReviewDecision => ReviewDecision.make(decisionFromFlags(flags))
