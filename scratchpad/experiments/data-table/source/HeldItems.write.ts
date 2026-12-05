/**
 * The write side of the held items: the one writer of the store the query reads. A save checks the edit against the
 * stored item, writes the item whole at one revision more, or says why not and writes nothing. The harness's meddling
 * (a save as someone else, a removal) is the store's only other writer, so a conflict, a refused undo and a record that
 * is gone can each be reached.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SubscriptionRef from "effect/SubscriptionRef"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { cannotHoldWords, unreadWords } from "../primitives/EditWords.data.ts"
import { heldRepresentation } from "../table/Classify.rules.ts"
import type { CellAt, RecordKey, Revision } from "../table/Edit.ts"
import { CellEdit, ColumnAccess, EditProblem, EditValue } from "../table/Edit.ts"
import { editValueOf, floorReading, heldOf } from "../table/EditReading.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import type { DefinedTable } from "../table/Table.ts"
import type { TableWrite } from "../table/TableWrite.ts"
import { SaveRefused } from "../table/TableWrite.ts"
import { HeldItems } from "./HeldItems.service.ts"
import type { ItemRow } from "./ItemsSource.service.ts"
import { fileSamples } from "./ScratchItems.query.ts"
import type { FileSample } from "./ScratchItems.query.ts"

type Held = Readonly<Record<FileSample, ReadonlyArray<StoredItem>>>

// Where an item is held: its file, its place in the file, and the item.
interface Found {
  readonly sample: FileSample
  readonly index: number
  readonly item: StoredItem
}

const sameValue = S.toEquivalence(EditValue)
const checkItem = S.decodeUnknownEffect(S.toType(StoredItem))

const findItem = (held: Held, row: string): O.Option<Found> =>
  A.findFirst(fileSamples, (sample) =>
    O.map(A.findFirstWithIndex(held[sample], (item) => item.id === row), ([item, index]) => ({ sample, index, item }))
  )

const replaced = (held: Held, { sample, index }: Found, item: StoredItem): Held => ({
  ...held,
  [sample]: O.getOrElse(A.replace(held[sample], index, item), () => held[sample])
})

const removed = (held: Held, { sample, index }: Found): Held => ({ ...held, [sample]: A.remove(held[sample], index) })

const problemOf = (column: ResolvedColumn<ItemRow>, words: string) =>
  EditProblem.make({ property: PropertyApiName.make(column.property.name), words })

/**
 * How a save is checked against the stored item: at the edit's own revision, as the table sends it, or at the stored
 * one, as someone else saving now would.
 *
 * @category models
 */
type At = "Edit" | "Stored"

/**
 * The write service over the held items for a table that shows them: what `save` writes, and the harness's meddling.
 *
 * @category constructors
 */
export const heldItemsWrite = Effect.fnUntraced(function* (table: DefinedTable<ItemRow>) {
  const store = yield* HeldItems
  const { metadata } = table

  const columnOf = (property: string) => A.findFirst(table.columns, (column) => column.property.name === property)

  // The value the row shows in the column, as an edit's value: blank when absent, the words its cell said when it is
  // not of the column's type.
  const storedValue = (column: ResolvedColumn<ItemRow>, row: ItemRow): EditValue => {
    const reader = A.findFirst(metadata.ordered, (property) => property.name === column.property.name)
    return O.match(O.flatMap(reader, (property) => property.value(row)), {
      onNone: () => EditValue.cases.Blank.make({}),
      onSome: (value) =>
        O.getOrElse(editValueOf(column.property.definition.dataType.type, value), () =>
          EditValue.cases.NotOwn.make({ shown: String(value) })
        )
    })
  }

  // The edit's value written back as the item holds it: through the value type's write where the column's value type
  // reads what it holds, then absent as the field holds absence. None for a value it cannot write.
  const heldValue = (column: ResolvedColumn<ItemRow>, after: EditValue): O.Option<unknown> => {
    if (EditValue.guards.NotOwn(after)) return O.none()
    const definition = column.property.definition
    const write = O.flatMap(
      O.flatMap(definition.valueTypeApiName, (name) => HashMap.get(metadata.valueTypes.known, name)),
      (type) => type.write
    )
    const written = O.match(heldOf(after), {
      onNone: () => O.some(O.none()),
      onSome: (value) =>
        O.match(write, {
          onNone: () => O.some(O.some(value)),
          onSome: (back) => O.map(back(value), O.some)
        })
    })
    const representation = O.match(R.get(metadata.held, PropertyApiName.make(column.property.name)), {
      onNone: () => "Plain" as const,
      onSome: heldRepresentation
    })
    return O.map(written, (value) =>
      representation === "Option"
        ? value
        : O.getOrElse(value, () => (representation === "Nullable" || representation === "Nullish" ? null : undefined))
    )
  }

  const write = (edit: CellEdit, at: At): Effect.Effect<ItemRow, SaveRefused<ItemRow>> =>
    O.match(columnOf(edit.property), {
      onNone: () =>
        Effect.fail(
          SaveRefused.NotAllowed({
            problem: EditProblem.make({ property: edit.property, words: `${edit.property} ${unreadWords.None}` })
          })
        ),
      onSome: (column) =>
        ColumnAccess.is.Reads(column.access)
          ? Effect.fail(SaveRefused.NotAllowed({ problem: problemOf(column, `${column.label} ${unreadWords.None}`) }))
          : SubscriptionRef.modifySomeEffect(store, (held) =>
              O.match(findItem(held, edit.row), {
                onNone: () => Effect.fail(SaveRefused.Gone({ row: edit.row })),
                onSome: (found) => saveFound(held, found, column, edit, at)
              })
            )
    })

  const saveFound = Effect.fnUntraced(function* (
    held: Held,
    found: Found,
    column: ResolvedColumn<ItemRow>,
    edit: CellEdit,
    at: At
  ): Effect.fn.Return<readonly [ItemRow, O.Option<Held>], SaveRefused<ItemRow>> {
    const row = itemsDerived.row(found.item)
    const revision = at === "Edit" ? edit.revision : found.item.revision
    if (revision !== found.item.revision) {
      // Safe to send twice: an older revision whose value is already stored answers the row and writes nothing.
      if (sameValue(storedValue(column, row), edit.after)) return [row, O.none()] as const
      return yield* Effect.fail(SaveRefused.ChangedMeanwhile({ stored: row, revision: found.item.revision }))
    }
    const cannotHold = SaveRefused.Invalid({
      problem: problemOf(column, `${column.label} ${cannotHoldWords} ${floorReading(column).show(edit.after)}.`)
    })
    const value = heldValue(column, edit.after)
    if (O.isNone(value)) return yield* Effect.fail(cannotHold)
    const stored = yield* checkItem({
      ...found.item,
      [column.property.name]: value.value,
      revision: found.item.revision + 1
    }).pipe(Effect.mapError(() => cannotHold))
    return [itemsDerived.row(stored), O.some(replaced(held, found, stored))] as const
  })

  const write_: TableWrite<ItemRow> = {
    revisionOf: (row): Revision => row.revision,
    save: (edit) => write(edit, "Edit")
  }

  return {
    write: write_,
    meddle: {
      /** Saves one value at the stored revision, as another person would. */
      saveAsSomeoneElse: (cell: CellAt, after: EditValue) =>
        write(CellEdit.make({ row: cell.row, property: cell.property, before: after, after, revision: 1 }), "Stored"),
      /** Removes the record from the store. */
      remove: (row: RecordKey): Effect.Effect<void, SaveRefused<ItemRow>> =>
        SubscriptionRef.modifySomeEffect(store, (held) =>
          O.match(findItem(held, row), {
            onNone: () => Effect.fail(SaveRefused.Gone({ row })),
            onSome: (found) => Effect.succeed([undefined, O.some(removed(held, found))] as const)
          })
        )
    }
  }
})
