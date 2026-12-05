/**
 * The held items' one writer: a save answers the row one revision on, an older revision is a conflict unless the value
 * is already stored, a record that is gone says so, the store's own check refuses what the browser let through, and
 * over any sequence of saves and meddling no write skips a revision or lands on an older one.
 */
import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { itemsTable } from "../../DataTable.data.tsx"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import { Day } from "../../core/Value/Value.model.ts"
import { HeldItems } from "../../source/HeldItems.service.ts"
import { heldItemsWrite } from "../../source/HeldItems.write.ts"
import { heldSamples } from "../../source/LongSample.rules.ts"
import { sampleItemsLayer } from "../../source/SampleItems.layer.ts"
import { SampleItems } from "../../source/SampleItems.service.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { ItemSample } from "../../source/ScratchItems.query.ts"
import { CellAt, CellEdit, EditValue, RecordKey } from "../../table/Edit.ts"
import { SaveRefused } from "../../table/TableWrite.ts"

const items = Result.getOrThrow(itemsTable)

const whole = (value: number) => EditValue.cases.Integer.make({ value })

const editOf = (
  item: { readonly id: string; readonly revision: number },
  property: string,
  after: EditValue,
  revision = item.revision
) =>
  CellEdit.make({
    row: RecordKey.make(item.id),
    property: PropertyApiName.make(property),
    before: after,
    after,
    revision
  })

// A store of its own for each test, made from the samples as the layer makes it but with a long sample of two copies,
// with its writer and the harness's meddling.
const fresh = Effect.gen(function* () {
  const samples = yield* SampleItems
  const store = yield* SubscriptionRef.make(heldSamples(samples, 2))
  const { write, meddle } = yield* heldItemsWrite(items).pipe(Effect.provideService(HeldItems, store))
  const first = A.headNonEmpty(samples.Messy as A.NonEmptyReadonlyArray<StoredItem>)
  const storedOf = (id: string) =>
    store.pipe(
      SubscriptionRef.get,
      Effect.map((held) => A.findFirst(held.Messy, (item) => item.id === id))
    )
  return { store, write, meddle, first, storedOf }
})

layer(sampleItemsLayer)("the held items' one writer", (it) => {
  it.effect(
    "a save answers the row at one revision more, and the store holds it",
    Effect.fnUntraced(function* () {
      const { write, first, storedOf } = yield* fresh
      const saved = yield* write.save(editOf(first, "quantityOnHand", whole(12)))
      expect(saved.quantityOnHand).toBe(12)
      expect(saved.revision).toBe(first.revision + 1)
      expect(write.revisionOf(saved)).toBe(first.revision + 1)
      const stored = yield* storedOf(first.id)
      expect(O.map(stored, (item) => [item.quantityOnHand, item.revision])).toEqual(O.some([12, first.revision + 1]))
    })
  )

  it.effect(
    "each editing kind writes back as the item holds it: a cost, a count left blank, a day",
    Effect.fnUntraced(function* () {
      const { write, first } = yield* fresh
      const cost = BigDecimal.fromStringUnsafe("1.005")
      const costed = yield* write.save(editOf(first, "unitCost", EditValue.cases.Decimal.make({ value: cost })))
      expect(BigDecimal.equals(costed.unitCost, cost)).toBe(true)
      const blank = yield* write.save(editOf(costed, "reorderPoint", EditValue.cases.Blank.make({})))
      expect(blank.reorderPoint).toEqual(O.none())
      const day = Result.getOrThrow(S.decodeResult(Day)("2024-06-19"))
      const dated = yield* write.save(editOf(blank, "firstReceivedOn", EditValue.cases.Date.make({ value: day })))
      expect(O.map(dated.firstReceivedOn, DateTime.formatIsoDateUtc)).toEqual(O.some("2024-06-19"))
      expect(dated.revision).toBe(first.revision + 3)
    })
  )

  it.effect(
    "at an older revision with another value, ChangedMeanwhile with the stored row, and the store unchanged",
    Effect.fnUntraced(function* () {
      const { write, meddle, first, store } = yield* fresh
      const cell = CellAt.make({ row: RecordKey.make(first.id), property: PropertyApiName.make("quantityOnHand") })
      yield* meddle.saveAsSomeoneElse(cell, whole(40))
      const before = yield* SubscriptionRef.get(store)
      const refused = yield* Effect.flip(write.save(editOf(first, "quantityOnHand", whole(12))))
      expect(SaveRefused.$is("ChangedMeanwhile")(refused)).toBe(true)
      if (SaveRefused.$is("ChangedMeanwhile")(refused)) {
        expect(refused.stored.quantityOnHand).toBe(40)
        expect(refused.revision).toBe(first.revision + 1)
      }
      const after = yield* SubscriptionRef.get(store)
      expect(after).toBe(before)
    })
  )

  it.effect(
    "at an older revision with the value already stored, the stored row and nothing written",
    Effect.fnUntraced(function* () {
      const { write, first, store } = yield* fresh
      const saved = yield* write.save(editOf(first, "quantityOnHand", whole(12)))
      const before = yield* SubscriptionRef.get(store)
      const again = yield* write.save(editOf(first, "quantityOnHand", whole(12)))
      expect(again.revision).toBe(saved.revision)
      const after = yield* SubscriptionRef.get(store)
      expect(after).toBe(before)
    })
  )

  it.effect(
    "a removed row is Gone",
    Effect.fnUntraced(function* () {
      const { write, meddle, first } = yield* fresh
      yield* meddle.remove(RecordKey.make(first.id))
      const refused = yield* Effect.flip(write.save(editOf(first, "quantityOnHand", whole(12))))
      expect(refused).toEqual(SaveRefused.Gone({ row: RecordKey.make(first.id) }))
    })
  )

  it.effect(
    "a copied row of the long sample saves like any other, and a messy item saved is the long sample's first copy too",
    Effect.fnUntraced(function* () {
      const { write, meddle, first, store } = yield* fresh
      const start = yield* SubscriptionRef.get(store)
      const copy = O.getOrThrow(A.get(start.Long, start.Messy.length))
      expect(copy.name).toBe(`${first.name} (2)`)
      const saved = yield* write.save(editOf(copy, "quantityOnHand", whole(12)))
      expect(saved.quantityOnHand).toBe(12)
      const copied = yield* write.save(editOf(first, "quantityOnHand", whole(7)))
      const held = yield* SubscriptionRef.get(store)
      const inLong = (id: string) => A.findFirst(held.Long, (item) => item.id === id)
      expect(O.map(inLong(copy.id), (item) => [item.quantityOnHand, item.revision])).toEqual(
        O.some([12, copy.revision + 1])
      )
      expect(inLong(first.id)).toEqual(A.findFirst(held.Messy, (item) => item.id === first.id))
      expect(O.map(inLong(first.id), (item) => item.revision)).toEqual(O.some(copied.revision))
      yield* meddle.remove(RecordKey.make(first.id))
      const gone = yield* SubscriptionRef.get(store)
      expect(A.some(gone.Long, (item) => item.id === first.id)).toBe(false)
      expect(A.some(gone.Messy, (item) => item.id === first.id)).toBe(false)
    })
  )

  it.effect(
    "-5 sent past the browser is Invalid, naming Qty on hand, and nothing is written",
    Effect.fnUntraced(function* () {
      const { write, first, store } = yield* fresh
      const before = yield* SubscriptionRef.get(store)
      const refused = yield* Effect.flip(write.save(editOf(first, "quantityOnHand", whole(-5))))
      expect(SaveRefused.$is("Invalid")(refused)).toBe(true)
      if (SaveRefused.$is("Invalid")(refused)) {
        expect(refused.problem.property).toBe("quantityOnHand")
        expect(refused.problem.words).toContain("Qty on hand")
      }
      const after = yield* SubscriptionRef.get(store)
      expect(after).toBe(before)
    })
  )

  it.effect(
    "a column that reads, and a property the table does not show, are NotAllowed",
    Effect.fnUntraced(function* () {
      const { write, first } = yield* fresh
      const sku = yield* Effect.flip(write.save(editOf(first, "sku", EditValue.cases.String.make({ value: "X-1" }))))
      expect(SaveRefused.$is("NotAllowed")(sku)).toBe(true)
      const stocking = yield* Effect.flip(write.save(editOf(first, "stocking", EditValue.cases.Blank.make({}))))
      expect(SaveRefused.$is("NotAllowed")(stocking)).toBe(true)
    })
  )

  // One step of the sequence: a save by the table at its own revision or one older, someone else's save, a removal.
  const Step = S.Union([
    S.TaggedStruct("Save", {
      row: S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })),
      quantity: S.Int.check(S.isBetween({ minimum: 0, maximum: 2 })),
      older: S.Boolean
    }),
    S.TaggedStruct("Meddle", {
      row: S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })),
      quantity: S.Int.check(S.isBetween({ minimum: 0, maximum: 2 }))
    }),
    S.TaggedStruct("Remove", { row: S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })) })
  ])

  it.effect.prop(
    "over any sequence of saves and meddling, each write raises the revision by one and none lands at an older one",
    [S.Array(Step).check(S.isMaxLength(12))],
    Effect.fnUntraced(function* ([steps]) {
      const { write, meddle, store } = yield* fresh
      const start = yield* SubscriptionRef.get(store)
      const ids = A.map(A.take(start.Messy, 4), (item) => item.id)
      for (const step of steps) {
        const id = O.getOrElse(A.get(ids, step.row), () => "")
        const held = yield* SubscriptionRef.get(store)
        const before = A.findFirst(held.Messy, (item) => item.id === id)
        const cell = CellAt.make({ row: RecordKey.make(id), property: PropertyApiName.make("quantityOnHand") })
        const older = step._tag === "Save" && step.older && O.exists(before, (item) => item.revision > 1)
        const outcome = yield* Effect.result(
          step._tag === "Remove"
            ? meddle.remove(cell.row)
            : step._tag === "Meddle"
              ? meddle.saveAsSomeoneElse(cell, whole(step.quantity))
              : O.match(before, {
                  onNone: () => write.save(editOf({ id, revision: 1 }, "quantityOnHand", whole(step.quantity))),
                  onSome: (item) =>
                    write.save(
                      editOf(item, "quantityOnHand", whole(step.quantity), older ? item.revision - 1 : item.revision)
                    )
                })
        )
        const stored = yield* SubscriptionRef.get(store)
        const after = A.findFirst(stored.Messy, (item) => item.id === id)
        if (step._tag === "Remove") {
          expect(O.isNone(after)).toBe(true)
          continue
        }
        if (O.isNone(before)) {
          expect(Result.isFailure(outcome)).toBe(true)
          expect(O.isNone(after)).toBe(true)
          continue
        }
        const was = before.value
        const now = O.getOrThrow(after)
        if (older) {
          // No write at an older revision: the item is the very one stored before.
          expect(now).toBe(was)
        } else {
          expect(now.revision).toBe(was.revision + 1)
          expect(now.quantityOnHand).toBe(step.quantity)
        }
      }
    }),
    { arbitrary: { runs: 60 } }
  )
})

describe("the query over the one store", () => {
  layer(scratchItemsLayer)("a save is what the next read serves", (it) => {
    it.effect(
      "the query's pages read the store again, so a saved value is served",
      Effect.fnUntraced(function* () {
        const { write } = yield* heldItemsWrite(items)
        const api = yield* ScratchItemsApi.clientInProcess
        const first = yield* api.ScratchItems({ sample: ItemSample.Enum.Messy }, { take: 1 })
        const item = A.headNonEmpty(first.entries as A.NonEmptyReadonlyArray<StoredItem>)
        yield* write.save(editOf(item, "quantityOnHand", whole(7)))
        const all = yield* Stream.runCollect(api.ScratchItems.entries({ sample: ItemSample.Enum.Messy }))
        expect(O.map(A.head(all), (row) => [row.quantityOnHand, row.revision])).toEqual(O.some([7, item.revision + 1]))
      })
    )
  })
})
