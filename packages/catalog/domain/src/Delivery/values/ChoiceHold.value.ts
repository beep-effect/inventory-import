/**
 * Why a choice made offline waits for the person, saved with the choice. It names what the choice would do, what the
 * shared import holds instead and whose that is, so a screen can show both without another read.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { DraftStanding } from "../../Draft/values/DraftStanding.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ChoiceRefusal } from "./ChoiceRefusal.value.ts"

const position = S.OptionFromNullOr(S.Natural)

/**
 * The part of the shared import a choice was held against
 *
 * **Details**
 *
 * "Use mine" lets a choice pass only while the import still holds exactly this. A colleague's undo has no number of
 * its own in the review, so every number a row carries is compared and not the latest alone.
 *
 * @see {@link ShownImport.Encoded} for the fields, including `matching` and `decidedAt`
 * @category models
 */
export class ShownImport extends S.Opaque<ShownImport, { readonly brand: unique symbol }>()(
  S.Struct({
    matching: Change.annotateKey({ description: "The change of the last column match; 0 for the staged columns" }),
    decidedAt: Change.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "The change of the row's own decision; 0 for none, or for a column's choice" })
    ),
    undoneAt: Change.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "The change last taken back on the row; 0 for none, or for a column's choice" })
    ),
    groupedAt: Change.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "The newest group decision over the row; 0 for none, or for a column's choice" })
    ),
    reads: S.OptionFromNullOr(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "What the shared cell reads, or null for a column's choice or a row not listed" })
    ),
    lost: S.Array(Change).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "The changes of the decisions a match was shown to take back" })
    )
  }).pipe($I.annotate("ShownImport", { description: "The part of the shared import a choice was held against" }))
) {
  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace ShownImport {
  /**
   * The `ShownImport` shape as it is encoded.
   *
   * @see {@link ShownImport} for the schema that checks the fields, including `matching` and `decidedAt`
   * @category models
   */
  export interface Encoded {
    readonly matching: number
    readonly decidedAt: number
    readonly undoneAt: number
    readonly groupedAt: number
    readonly reads: string | null
    readonly lost: ReadonlyArray<number>
  }
}

/**
 * CellChanged: the shared cell reads otherwise. RowDecided: a colleague changed the row. ColumnsChanged: a colleague
 * matched a column. DecisionsLost: the match would take back others' decisions. ImportClosed: the import takes no
 * choice. TakeBackRefused: the import refused the take-back. ValueNotPutBack: the import cannot put back what was
 * under the choice
 *
 * @see {@link HoldReasonKind.Encoded} for the input alternatives including `"CellChanged"` and `"RowDecided"`
 * @see {@link HoldReason} for the cases these tags distinguish
 * @category models
 */
export const HoldReasonKind = LiteralKit([
  "CellChanged",
  "RowDecided",
  "ColumnsChanged",
  "DecisionsLost",
  "ImportClosed",
  "TakeBackRefused",
  "ValueNotPutBack"
]).pipe(
  $I.annotate("HoldReasonKind", {
    description:
      "CellChanged: the shared cell reads otherwise. RowDecided: a colleague changed the row. ColumnsChanged: a colleague matched a column. DecisionsLost: the match would take back others' decisions. ImportClosed: the import takes no choice. TakeBackRefused: the import refused the take-back. ValueNotPutBack: the import cannot put back what was under the choice"
  })
)
export type HoldReasonKind = typeof HoldReasonKind.Type
export declare namespace HoldReasonKind {
  /**
   * The encoded value of `HoldReasonKind`, written out.
   *
   * @see {@link HoldReasonKind} for the schema that distinguishes cases such as `"CellChanged"` and `"RowDecided"`
   * @category models
   */
  export type Encoded =
    | "CellChanged"
    | "RowDecided"
    | "ColumnsChanged"
    | "DecisionsLost"
    | "ImportClosed"
    | "TakeBackRefused"
    | "ValueNotPutBack"
}

const values = {
  mine: S.String.annotateKey({ description: "What the cell reads once this choice, or its take-back, is recorded" }),
  reads: S.OptionFromNullOr(S.String).annotateKey({
    description: "What the shared cell reads now, or null when the review no longer lists the row"
  })
}
const by = {
  by: S.OptionFromNullOr(S.String).annotateKey({
    description: "The name of who made the shared change, or null when nobody outside this draft is known to have"
  })
}

class HoldCellChanged extends S.Opaque<HoldCellChanged, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("CellChanged"), ...values, ...by }).pipe(
    $I.annotate("HoldCellChanged", { description: "The shared cell reads otherwise than when the person typed" })
  )
) {}

class HoldRowDecided extends S.Opaque<HoldRowDecided, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("RowDecided"),
    ...values,
    ...by,
    decision: S.OptionFromNullOr(RowDecision).annotateKey({
      description: "The row's whole decision in the import, or null when it holds none"
    })
  }).pipe($I.annotate("HoldRowDecided", { description: "The row was decided, grouped or undone outside this draft" }))
) {}

class HoldColumnsChanged extends S.Opaque<HoldColumnsChanged, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ColumnsChanged"),
    field: Field.annotateKey({ description: "The field the choice is about" }),
    mine: position.annotateKey({ description: "The position of the column this choice gives it, or null for none" }),
    fields: S.Array(
      S.Struct({
        field: Field,
        device: position.annotateKey({ description: "The column it reads on the device, or null for none" }),
        shared: position.annotateKey({ description: "The column it reads in the import, or null for none" }),
        by: S.OptionFromNullOr(S.String).annotateKey({
          description: "Who gave it that column in the import, or null when nobody outside this draft is known to have"
        })
      })
    ).annotateKey({ description: "Every field that reads another column in the import than on the device" })
  }).pipe($I.annotate("HoldColumnsChanged", { description: "The import's columns were matched outside this draft" }))
) {}

class HoldDecisionsLost extends S.Opaque<HoldDecisionsLost, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DecisionsLost"),
    field: Field.annotateKey({ description: "The field the choice is about" }),
    mine: position.annotateKey({ description: "The position of the column this choice gives it, or null for none" }),
    rows: S.NonEmptyArray(
      S.Struct({
        row: S.String.annotateKey({ description: "The row's id" }),
        field: Field.annotateKey({ description: "The field the lost part is about" }),
        part: TakenBackKind.annotateKey({ description: "Which part of the decision is lost" }),
        ...by
      })
    ).annotateKey({ description: "Every part of a decision the match would take back" })
  }).pipe(
    $I.annotate("HoldDecisionsLost", { description: "The match would take back decisions this draft did not record" })
  )
) {}

class HoldImportClosed extends S.Opaque<HoldImportClosed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ImportClosed"),
    standing: DraftStanding.annotateKey({ description: "How the import stands instead of open" })
  }).pipe($I.annotate("HoldImportClosed", { description: "The import takes no choice, for example after a confirm" }))
) {}

class HoldTakeBackRefused extends S.Opaque<HoldTakeBackRefused, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakeBackRefused"),
    reason: ChoiceRefusal.annotateKey({ description: "Why the import refused it" })
  }).pipe($I.annotate("HoldTakeBackRefused", { description: "The import changed while the take-back was on its way" }))
) {}

class HoldValueNotPutBack extends S.Opaque<HoldValueNotPutBack, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("ValueNotPutBack"),
    ...values,
    reason: S.OptionFromNullOr(ChoiceRefusal).annotateKey({
      description: "Why the import refused to put it back, or null when it does not say what was there"
    })
  }).pipe(
    $I.annotate("HoldValueNotPutBack", {
      description: "The cell would read what the file had, although a colleague's value may have been under the choice"
    })
  )
) {}

/**
 * What keeps a choice, or its take-back, on the device
 *
 * @see {@link HoldReason.Encoded} for the cases, including those tagged `CellChanged` and `RowDecided`
 * @category models
 */
export const HoldReason = HoldReasonKind.mapMembers(() =>
  Tuple.make(
    HoldCellChanged,
    HoldRowDecided,
    HoldColumnsChanged,
    HoldDecisionsLost,
    HoldImportClosed,
    HoldTakeBackRefused,
    HoldValueNotPutBack
  )
).pipe(
  $I.annotate("HoldReason", { description: "What keeps a choice, or its take-back, on the device" }),
  S.toTaggedUnion("kind")
)
export type HoldReason = typeof HoldReason.Type
export declare namespace HoldReason {
  /**
   * The `HoldReason` shape as it is encoded.
   *
   * @see {@link HoldReason} for the schema that checks the cases, including those tagged `CellChanged` and `RowDecided`
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "CellChanged"
        readonly mine: string
        readonly reads: string | null
        readonly by: string | null
      }
    | {
        readonly kind: "RowDecided"
        readonly mine: string
        readonly reads: string | null
        readonly by: string | null
        readonly decision: RowDecision.Encoded | null
      }
    | {
        readonly kind: "ColumnsChanged"
        readonly field: Field.Encoded
        readonly mine: number | null
        readonly fields: ReadonlyArray<{
          readonly field: Field.Encoded
          readonly device: number | null
          readonly shared: number | null
          readonly by: string | null
        }>
      }
    | {
        readonly kind: "DecisionsLost"
        readonly field: Field.Encoded
        readonly mine: number | null
        readonly rows: readonly [LostPart, ...ReadonlyArray<LostPart>]
      }
    | { readonly kind: "ImportClosed"; readonly standing: DraftStanding.Encoded }
    | { readonly kind: "TakeBackRefused"; readonly reason: ChoiceRefusal.Encoded }
    | {
        readonly kind: "ValueNotPutBack"
        readonly mine: string
        readonly reads: string | null
        readonly reason: ChoiceRefusal.Encoded | null
      }

  /**
   * One part of a decision a match would take back, as it is encoded.
   *
   * @category models
   */
  export interface LostPart {
    readonly row: string
    readonly field: Field.Encoded
    readonly part: TakenBackKind.Encoded
    readonly by: string | null
  }
}

/**
 * A choice that waits for the person: why, and what of the import they are shown
 *
 * @see {@link ChoiceHold.Encoded} for the `shown` and `why` fields
 * @category models
 */
export class ChoiceHold extends S.Opaque<ChoiceHold, { readonly brand: unique symbol }>()(
  S.Struct({
    shown: S.OptionFromNullOr(ShownImport).annotateKey({
      description: "What using the person's own value lets pass, or null when nothing can"
    }),
    why: HoldReason.annotateKey({ description: "What keeps the choice on the device" })
  }).pipe(
    $I.annotate("ChoiceHold", {
      description: "A choice that waits for the person: why, and what of the import they are shown"
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace ChoiceHold {
  /**
   * The `ChoiceHold` shape as it is encoded.
   *
   * @see {@link ChoiceHold} for the schema that checks the `shown` and `why` fields
   * @category models
   */
  export interface Encoded {
    readonly shown: ShownImport.Encoded | null
    readonly why: HoldReason.Encoded
  }
}
