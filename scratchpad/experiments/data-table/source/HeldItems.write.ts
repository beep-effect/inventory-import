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

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { itemsDerived } from "../ItemsDerived.data.ts"
import { checkWords, unreadWords } from "@inventory/data-table/EditWords.data"
import { heldRepresentation } from "@inventory/data-table/Classify.rules"
import type { CellAt, RecordKey, Revision } from "@beep/table-schema/Edit"
import { CellEdit, ColumnAccess, EditProblem, EditValue } from "@beep/table-schema/Edit"
import { floorReading, heldOf, rowValueOf } from "@inventory/data-table/EditReading.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import type { DefinedTable } from "@inventory/data-table/Table.rules"
import type { TableWrite } from "@inventory/data-table/values/SaveRefused.value"
import { SaveRefused } from "@inventory/data-table/values/SaveRefused.value"
import type { HeldSamples as Held } from "./HeldItems.service.ts"
import { HeldItems } from "./HeldItems.service.ts"
import type { ItemRow } from "./ItemsSource.service.ts"
import { ItemSample } from "./ScratchItems.query.ts"

// Where an item is held: each sample holding it with its place there (the messy sample's items are also the long
// sample's first copy), and the item.
interface Found {
  readonly places: A.NonEmptyReadonlyArray<readonly [ItemSample, number]>
  readonly item: StoredItem
}

const sameValue = S.toEquivalence(EditValue)
const checkItem = S.decodeUnknownEffect(S.toType(StoredItem))

const findItem = (held: Held, row: string): O.Option<Found> => {
  const places = A.getSomes(
    A.map(ItemSample.literals, (sample) =>
      O.map(A.findFirstIndex(held[sample], (item) => item.id === row), (index) => [sample, index] as const)
    )
  )
  return A.isReadonlyArrayNonEmpty(places)
    ? O.map(A.get(held[A.headNonEmpty(places)[0]], A.headNonEmpty(places)[1]), (item) => ({ places, item }))
    : O.none()
}

// The item written in every sample that holds it, so the long sample's first copy stays the messy items themselves.
const replaced = (held: Held, { places }: Found, item: StoredItem): Held =>
  A.reduce(places, held, (next, [sample, index]) => ({
    ...next,
    [sample]: O.getOrElse(A.replace(next[sample], index, item), () => next[sample])
  }))

const removed = (held: Held, { places }: Found): Held =>
  A.reduce(places, held, (next, [sample, index]) => ({ ...next, [sample]: A.remove(next[sample], index) }))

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

  const storedValue = (column: ResolvedColumn<ItemRow>, row: ItemRow): EditValue => rowValueOf(metadata, column, row)

  // The edit's value written back as the item holds it: through the value type's write where the column's value type
  // reads what it holds, then absent as the field holds absence. None for a value it cannot write.
  const heldValue = (column: ResolvedColumn<ItemRow>, after: EditValue): O.Option<unknown> => {
    if (EditValue.guards.NotOwn(after)) return O.none()
    const definition = column.property.definition
    const write = definition.valueTypeApiName.pipe(
      O.flatMap((name) => HashMap.get(metadata.valueTypes.known, name)),
      O.flatMap((type) => type.write)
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
      problem: problemOf(column, `${column.label} ${checkWords.cannotHold} ${floorReading(column).show(edit.after)}.`)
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
