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
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SubscriptionRef from "effect/SubscriptionRef"

import { LiteralKit } from "@beep/schema/LiteralKit"
import type { CellAt, RecordKey, Revision } from "@beep/table-schema/Edit"
import { CellEdit, ColumnAccess, EditProblem, EditValue } from "@beep/table-schema/Edit"
import { HeldRepresentation } from "@beep/table-schema/HeldRepresentation"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { heldRepresentation } from "@inventory/data-table/Classify.rules"
import { floorReading, heldOf, rowValueOf } from "@inventory/data-table/EditReading.rules"
import { checkWords, unreadWords } from "@inventory/data-table/EditWords.data"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import type { DefinedTable } from "@inventory/data-table/Table.rules"
import type { TableWrite } from "@inventory/data-table/values/SaveRefused.value"
import { SaveRefused } from "@inventory/data-table/values/SaveRefused.value"

import { itemsDerived } from "../ItemsDerived.data.ts"
import { $I } from "../internal/identity.ts"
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
// A value a field holds as null, or as left out, when the edit holds none: the schema writes the absence.
const heldAsNull = S.encodeEffect(S.OptionFromNullOr(S.Unknown))
const heldAsUndefined = S.encodeEffect(S.OptionFromUndefinedOr(S.Unknown))

const findItem: {
  (row: string): (held: Held) => O.Option<Found>
  (held: Held, row: string): O.Option<Found>
} = dual(2, (held: Held, row: string): O.Option<Found> => {
  const places = A.getSomes(
    A.map(ItemSample.literals, (sample) =>
      O.map(
        A.findFirstIndex(held[sample], (item) => item.id === row),
        (index) => [sample, index] as const
      )
    )
  )
  return A.isReadonlyArrayNonEmpty(places)
    ? O.map(A.get(held[A.headNonEmpty(places)[0]], A.headNonEmpty(places)[1]), (item) => ({ places, item }))
    : O.none()
})

// The item written in every sample that holds it, so the long sample's first copy stays the messy items themselves.
const replaced: {
  (found: Found, item: StoredItem): (held: Held) => Held
  (held: Held, found: Found, item: StoredItem): Held
} = dual(3, (held: Held, { places }: Found, item: StoredItem): Held =>
  A.reduce(places, held, (next, [sample, index]) =>
    O.match(A.replace(next[sample], index, item), {
      onNone: () => next,
      onSome: (items) => ({ ...next, [sample]: items })
    })
  )
)

const removed: {
  (found: Found): (held: Held) => Held
  (held: Held, found: Found): Held
} = dual(2, (held: Held, { places }: Found): Held =>
  A.reduce(places, held, (next, [sample, index]) => ({ ...next, [sample]: A.remove(next[sample], index) }))
)

const problemOf: {
  (words: string): (column: ResolvedColumn<ItemRow>) => EditProblem
  (column: ResolvedColumn<ItemRow>, words: string): EditProblem
} = dual(2, (column: ResolvedColumn<ItemRow>, words: string): EditProblem =>
  EditProblem.make({ property: PropertyApiName.make(column.property.name), words })
)

// How a save is checked against the stored item: at the edit's own revision, as the table sends it, or at the stored
// one, as someone else saving now would.
const At = LiteralKit(["Edit", "Stored"]).pipe(
  $I.annotate("SaveAt", { description: "The revision a held save is checked at: the edit's own, or the stored one." })
)

type At = typeof At.Type

/** What a save is checked with: the item where it is held, its column, the edit, and the revision it is checked at. */
interface SaveFound {
  readonly found: Found
  readonly column: ResolvedColumn<ItemRow>
  readonly edit: CellEdit
  readonly at: At
}

/**
 * The harness's meddling: a save as someone else, and a removal, each the store's other writer.
 *
 * @category models
 */
export interface HeldMeddle {
  /** Saves one value at the stored revision, as another person would. */
  readonly saveAsSomeoneElse: {
    (after: EditValue): (cell: CellAt) => Effect.Effect<ItemRow, SaveRefused<ItemRow>>
    (cell: CellAt, after: EditValue): Effect.Effect<ItemRow, SaveRefused<ItemRow>>
  }
  /** Removes the record from the store. */
  readonly remove: (row: RecordKey) => Effect.Effect<void, SaveRefused<ItemRow>>
}

/**
 * The write service over the held items, and the harness's meddling.
 *
 * @category models
 */
export interface HeldWrite {
  readonly write: TableWrite<ItemRow>
  readonly meddle: HeldMeddle
}

/**
 * The write service over the held items for a table that shows them: what `save` writes, and the harness's meddling.
 *
 * @category constructors
 */
export const heldItemsWrite = Effect.fnUntraced(function* (
  table: DefinedTable<ItemRow>
): Effect.fn.Return<HeldWrite, never, HeldItems> {
  const store = yield* HeldItems
  const { metadata } = table

  const columnOf = (property: string) => A.findFirst(table.columns, (column) => column.property.name === property)

  const storedValue: {
    (row: ItemRow): (column: ResolvedColumn<ItemRow>) => EditValue
    (column: ResolvedColumn<ItemRow>, row: ItemRow): EditValue
  } = dual(2, (column: ResolvedColumn<ItemRow>, row: ItemRow): EditValue => rowValueOf(metadata, column, row))

  // The edit's value written back as the item holds it: through the value type's write where the column's value type
  // reads what it holds, then absent as the field holds absence. None for a value it cannot write.
  const heldValue: {
    (after: EditValue): (column: ResolvedColumn<ItemRow>) => O.Option<Effect.Effect<unknown, S.SchemaError>>
    (column: ResolvedColumn<ItemRow>, after: EditValue): O.Option<Effect.Effect<unknown, S.SchemaError>>
  } = dual(2, (column: ResolvedColumn<ItemRow>, after: EditValue): O.Option<Effect.Effect<unknown, S.SchemaError>> => {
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
      onNone: () => HeldRepresentation.Enum.Plain,
      onSome: heldRepresentation
    })
    return O.map(written, (value) =>
      HeldRepresentation.match(representation, {
        Option: (): Effect.Effect<unknown, S.SchemaError> => Effect.succeed(value),
        Nullable: () => heldAsNull(value),
        Nullish: () => heldAsNull(value),
        Plain: () => heldAsUndefined(value),
        Undefinable: () => heldAsUndefined(value),
        Unknown: () => heldAsUndefined(value)
      })
    )
  })

  const write: {
    (at: At): (edit: CellEdit) => Effect.Effect<ItemRow, SaveRefused<ItemRow>>
    (edit: CellEdit, at: At): Effect.Effect<ItemRow, SaveRefused<ItemRow>>
  } = dual(2, (edit: CellEdit, at: At): Effect.Effect<ItemRow, SaveRefused<ItemRow>> =>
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
                onSome: (found) => saveFound(held, { found, column, edit, at })
              })
            )
    })
  )

  const saveFound: {
    (save: SaveFound): (held: Held) => Effect.Effect<readonly [ItemRow, O.Option<Held>], SaveRefused<ItemRow>>
    (held: Held, save: SaveFound): Effect.Effect<readonly [ItemRow, O.Option<Held>], SaveRefused<ItemRow>>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      held: Held,
      { at, column, edit, found }: SaveFound
    ): Effect.fn.Return<readonly [ItemRow, O.Option<Held>], SaveRefused<ItemRow>> {
      const row = itemsDerived.row(found.item)
      const revision = At.is.Edit(at) ? edit.revision : found.item.revision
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
      const fieldValue = yield* value.value.pipe(Effect.mapError(() => cannotHold))
      const stored = yield* checkItem(
        Struct.assign(found.item, {
          [column.property.name]: fieldValue,
          revision: found.item.revision + 1
        })
      ).pipe(Effect.mapError(() => cannotHold))
      return [itemsDerived.row(stored), O.some(replaced(held, found, stored))] as const
    })
  )

  const write_: TableWrite<ItemRow> = {
    revisionOf: (row): Revision => row.revision,
    save: (edit) => write(edit, At.Enum.Edit)
  }

  const saveAsSomeoneElse: HeldMeddle["saveAsSomeoneElse"] = dual(
    2,
    (cell: CellAt, after: EditValue): Effect.Effect<ItemRow, SaveRefused<ItemRow>> =>
      write(
        CellEdit.make({ row: cell.row, property: cell.property, before: after, after, revision: 1 }),
        At.Enum.Stored
      )
  )

  const remove: HeldMeddle["remove"] = (row) =>
    SubscriptionRef.modifySomeEffect(store, (held) =>
      O.match(findItem(held, row), {
        onNone: () => Effect.fail(SaveRefused.Gone({ row })),
        onSome: (found) => Effect.succeed([undefined, O.some(removed(held, found))] as const)
      })
    )

  return { write: write_, meddle: { saveAsSomeoneElse, remove } }
})
