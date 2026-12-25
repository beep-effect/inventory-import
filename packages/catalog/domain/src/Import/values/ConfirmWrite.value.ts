/**
 * One confirm of an import, as it is written in one atomic batch. The one thing not to break: one id for each row the
 * plan creates, so no ready row is left out of the write without a word.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { CatalogStamp } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Activity } from "@inventory/kernel/Activity"

import { $I } from "../../internal/identity.ts"
import { ConfirmPlan } from "../../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../../values/PlannedRow.value.ts"
import { ItemsAsRead } from "./ItemsAsRead.value.ts"
import { LineKept } from "./LineKept.value.ts"

// The fields of a confirm as it is written: given on their own, so a generated write is drawn from them.
const confirmWriteFields = {
  draft: ImportId,
  fileName: S.String.pipe(S.annotateKey({ description: "The import's file, for the audit line" })),
  confirm: ConfirmId,
  stamp: S.OptionFromNullOr(CatalogStamp).pipe(
    S.annotateKey({
      description:
        "The language the press was made in and its words' hash; none for a cut-off confirm finished later, which does not know them"
    })
  ),
  expected: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
    S.annotateKey({
      description:
        "The draft's revision the plan was worked out from: the confirm is written only while the draft is still at it"
    })
  ),
  unsaved: DecisionDelta.pipe(
    S.annotateKey({
      description:
        "The confirming person's own decisions not saved yet, already in the plan: saved under their name in the same write"
    })
  ),
  // The stored items, created rows and suggestions the confirm's judgement of its decisions across a re-match read:
  // the confirm is written only while they are still so. Given as the class itself, which an annotation would
  // rebuild into a plain struct.
  read: ItemsAsRead,
  plan: ConfirmPlan,
  itemIds: S.Array(ItemId).pipe(
    S.annotateKey({ description: "One id per row the plan creates, in the plan's order, made by the handler" })
  ),
  audit: Activity.pipe(
    S.annotateKey({ description: '"ImportedItems": its detail is filled in by the batch from what it counted' })
  ),
  line: LineKept.pipe(
    S.annotateKey({
      description:
        "Where the confirm's Activity line is kept: written with the confirm, or by the catalog's model, which took it"
    })
  ),
  finishedLate: S.OptionFromNullOr(Activity).pipe(
    S.annotateKey({
      description:
        '"FinishedACutOffImport", said beside the confirm\'s own line when the server finished it long after the press; none for a confirm written in time'
    })
  )
}

// A confirm's fields as they are written, with no check across them: what a write is decoded from.
class ConfirmWriteFields extends S.Opaque<ConfirmWriteFields, { readonly brand: unique symbol }>()(
  S.Struct(confirmWriteFields).pipe(
    $I.annotate("ConfirmWriteFields", { description: "The rows, counts and item IDs accepted for a confirmed import." })
  )
) {
  static readonly is = S.is(this)
}
// A write as plain values, not the wire class: what `ConfirmWrite` decodes to, so the handler builds one as it is.
type WriteShape = S.Struct.Type<typeof ConfirmWriteFields.fields>
const isWrite: (input: unknown) => input is WriteShape = ConfirmWriteFields.is

// What a generated write is drawn from: every field but the ids, and some ids to start from. The rows the plan creates
// are then counted and one id given to each (a drawn one while they last), so every write generated is one a store
// can be handed: a plan and ids drawn on their own almost never agree.
class ConfirmWriteSource extends S.Opaque<ConfirmWriteSource, { readonly brand: unique symbol }>()(
  S.Struct({ ...Struct.omit(confirmWriteFields, ["itemIds"]), drawnIds: confirmWriteFields.itemIds }).pipe(
    $I.annotate("ConfirmWriteSource", {
      description: "The fields used to generate a confirm write with consistent item IDs."
    })
  )
) {}

// The id a generated write gives its `index`th created row once the drawn ids run out: a version 4 UUID of its own.
const generatedItemId = (index: number): ItemId =>
  ItemId.make(`00000000-0000-4000-8000-${Str.padStart(12, "0")(index.toString(16))}`)

// The fields, decoded: a declaration only for what it generates. What it accepts is the fields' own, and the check
// across them stays on the write below, in its own words.
const WriteFields = S.declare(isWrite).pipe(
  $I.annotate("WriteFields", {
    description: "A confirm's fields, decoded",
    toCodecArbitrary: () =>
      S.link<WriteShape>()(ConfirmWriteSource, {
        decode: SchemaGetter.transform((source: ConfirmWriteSource) => {
          const { drawnIds, ...fields } = source
          const itemIds = A.map(A.filter(source.plan.rows, PlannedRow.guards.Ready), (_, index) =>
            O.match(A.get(drawnIds, index), {
              // Past the drawn ids, the row is given an id of its own.
              onNone: () => generatedItemId(index),
              onSome: identity
            })
          )
          return { ...fields, itemIds }
        }),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * One confirm of an import, as it is written
 *
 * **Details**
 *
 * One confirm, as it is written: its plan, the ids its new items take, and its audit line, in one atomic batch.
 * `finishedLate` is the second line of a confirm the server finished late, for the person who was told nothing at the
 * press: the history reads from it that the import was finished late.
 *
 * @see {@link ConfirmWrite.Encoded} for fields such as `draft` and `fileName`
 * @category models
 */
export class ConfirmWrite extends S.Opaque<ConfirmWrite, { readonly brand: unique symbol }>()(
  ConfirmWriteFields.pipe(S.decodeTo(WriteFields))
    // A store pairs the rows the plan creates with the ids in order, and a pairing stops at the shorter list: with
    // an id missing, a ready row would be left out of the write without a word.
    .check(
      S.makeFilter((write) => write.itemIds.length === A.filter(write.plan.rows, PlannedRow.guards.Ready).length, {
        description: "One id for each row the plan creates"
      })
    )
    .pipe($I.annotate("ConfirmWrite", { description: "One confirm of an import, as it is written" }))
) {
  static readonly is = S.is(this)
}
export declare namespace ConfirmWrite {
  /**
   * The `ConfirmWrite` shape as it is encoded.
   *
   * @see {@link ConfirmWrite} for the schema that checks fields such as `draft` and `fileName`
   * @category models
   */
  export interface Encoded {
    readonly draft: string
    readonly fileName: string
    readonly stamp: CatalogStamp.Encoded | null
    readonly confirm: string
    readonly expected: number
    readonly unsaved: DecisionDelta.Encoded
    readonly read: ItemsAsRead.Encoded
    readonly plan: ConfirmPlan.Encoded
    readonly itemIds: ReadonlyArray<string>
    readonly audit: Activity.Encoded
    readonly line: LineKept.Encoded
    readonly finishedLate: Activity.Encoded | null
  }
}
