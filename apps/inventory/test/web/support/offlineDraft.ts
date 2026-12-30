/**
 * One draft of the offline page, with one row, and one record of how its choices stand with the shared import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Change, Draft, Intent } from "@inventory/catalog-local/Draft"
import { RequestId } from "@inventory/kernel/Ids"

const labels = ["Bin X7", "name", "category", "uom", "unit_cost", "quantity_on_hand"]
const columns = A.map(labels, (label, index) => ({ letter: String.fromCharCode(65 + index), label, index }))
const row = {
  cells: A.map(["SHH-9574", "Oak", "packaging", "EA", "12.33", "3845"], (text) => ({ text })),
  rowNumber: 2
}

/** The import the draft is shared as. */
export const sharedImport = ImportId.make(SecureRandom.uuidV4Unsafe())

/** The press that matches SKU to the file's first column. */
export const matchSku = Change.cases.Match.make({
  choice: MappingChoice.make({ field: "sku", column: O.some(0), by: "Person", at: 0 })
})

/** The press that types a quantity in row 2. */
export const typeQuantity = (value: string) =>
  Change.cases.Edit.make({
    row: RowId.make("row-2"),
    patch: Patch.cases.Edit.make({ column: "quantityOnHand", value }),
    observed: "3845"
  })

/** The draft with these presses waiting, newest last. */
export const draftWith = (input: { readonly reviewing: boolean; readonly presses: ReadonlyArray<Change> }) =>
  S.decodeEffect(Draft)({
    source: {
      id: SecureRandom.uuidV4Unsafe(),
      start: {
        key: SecureRandom.uuidV4Unsafe(),
        head: {
          fileName: "test.csv",
          kind: "Csv",
          sheet: null,
          headerRowNumber: 1,
          notes: [],
          columns
        },
        rowCount: 1,
        chunkCount: 1
      },
      chunks: [{ seq: 0, rows: [row] }]
    },
    reviewing: input.reviewing,
    revision: input.presses.length,
    pending: [],
    redo: []
  }).pipe(
    Effect.orDie,
    Effect.map((draft) =>
      Draft.make(
        Struct.assign(draft, {
          pending: A.map(input.presses, (change, revision) =>
            Intent.make({
              id: SecureRandom.uuidV4Unsafe(),
              tab: SecureRandom.uuidV4Unsafe(),
              revision,
              after: O.none(),
              change
            })
          )
        })
      )
    )
  )

/** A command as it was frozen before its first send. */
export const frozen = Effect.fnUntraced(function* (): Effect.fn.Return<FrozenCommand> {
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([])).pipe(Effect.orDie)
  const command = MatchColumn.Command.make({ importId: sharedImport, columns, saw: 0, opening: 0 })
  return FrozenCommand.make({ id: RequestId.make(SecureRandom.uuidV4Unsafe()), command })
})

/** The record of a shared draft whose presses stand as given, in their order. */
export const recordOf = (input: { readonly draft: Draft; readonly deliveries: ReadonlyArray<ChoiceDelivery> }) =>
  SharedDraft.make({
    draftId: input.draft.source.id,
    sharing: Sharing.make({ state: SharingState.cases.Shared.make({ importId: sharedImport }), paused: false }),
    choices: A.zipWith(input.draft.pending, input.deliveries, ({ id }, delivery) =>
      SharedChoice.make({ id, opening: 0, delivery })
    )
  })
