// The Records page's questions through the real handlers and SQL: one page at a time, sorted and filtered by the
// database, one search box that forgives a typo, what the filters can offer, and an edit that never overwrites a
// change the person did not see. Every answer is the asking organization's only.
import { expect, layer } from "@effect/vitest"
import { Array as Arr, Effect, Option } from "effect"
import { HttpApiTest } from "effect/http-api"
import { Api, type RecordQueryParams } from "../../src/api/v1/Api.ts"
import { sample, stage } from "./support/files.ts"
import { as, TypedApp } from "./support/app.ts"
import { upload } from "./support/upload.ts"

const page = (
  search: string,
  extra: { readonly sort?: RecordQueryParams["sort"]; readonly filters?: RecordQueryParams["filters"] } = {}
) => ({
  query: {
    page: 1,
    perPage: 20,
    sort: extra.sort ?? [],
    filters: extra.filters ?? [],
    joinOperator: "and" as const,
    search
  }
})

layer(TypedApp)("the records page", (it) => {
  it.effect("pages, searches with a typo, filters, offers its facets and refuses a stale edit", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports", "records"])
      const marcus = as("mem_marcus")
      const view = yield* upload({ client, table: yield* stage(sample("records.csv")) }).pipe(marcus)
      // Every lossless fix accepted, the clash settled, the question and the missing code answered.
      const set = {
        "row-3": { kept: true, accepted: ["unit"] },
        "row-11": { out: true },
        "row-4": { accepted: ["quantity"] },
        "row-6": { edits: { date: "2026-03-04" } },
        "row-9": { edits: { date: "2026-03-04" } },
        "row-7": { accepted: ["unit"] },
        "row-8": { accepted: ["unit"] },
        "row-13": { edits: { code: "DSC-115" } }
      }
      yield* client.imports.commit({ params: { id: view.id }, payload: { set, clear: [] } }).pipe(marcus)

      const all = yield* client.records.page(page("")).pipe(as("mem_priya"))
      expect([all.total, all.pageCount]).toEqual([12, 1])
      // With no order chosen, by code.
      expect(Arr.map(Arr.take(all.data, 3), (record) => record.code)).toEqual(["BRK-040", "BRK-060", "CBL-3C"])

      // One letter wrong in a word of four or more still finds it; every word must be found, in any order.
      const typo = yield* client.records.page(page("brakcet")).pipe(marcus)
      expect(Arr.map(typo.data, (record) => record.code)).toEqual(["BRK-040", "BRK-060"])
      const words = yield* client.records.page(page("60 steel")).pipe(marcus)
      expect(Arr.map(words.data, (record) => record.code)).toEqual(["BRK-060"])
      const inNote = yield* client.records.page(page("racking")).pipe(marcus)
      expect(Arr.map(inNote.data, (record) => record.code)).toEqual(["LBR-SHOP"])

      // A price filter in dollars, compared in cents; an order on quantity, highest first.
      const cheap = yield* client.records
        .page(page("", { filters: [{ id: "price", value: "1.00", variant: "number", operator: "lt" }] }))
        .pipe(marcus)
      expect(Arr.map(cheap.data, (record) => record.code)).toEqual(["HB-M8-30", "WSH-M8"])
      const most = yield* client.records.page(page("", { sort: [{ id: "quantity", desc: true }] })).pipe(marcus)
      expect(Arr.map(Arr.take(most.data, 2), (record) => [record.code, record.quantity])).toEqual([
        ["HB-M8-30", 1250],
        ["WSH-M8", 900]
      ])

      const facets = yield* client.records.facets().pipe(marcus)
      expect(facets.total).toBe(12)
      expect(Arr.map(facets.unit, (count) => [count.value, count.count])).toEqual([
        ["Box", 1],
        ["Each", 5],
        ["Hour", 1],
        ["Kilogram", 3],
        ["Liter", 1],
        ["Meter", 1]
      ])
      expect(facets.price).toEqual({ min: 4, max: 4500 })

      // An edit made on the revision the person saw lands; one made on an older revision is refused with the record now.
      const disc = Option.getOrThrow(Arr.findFirst(all.data, (record) => record.code === "DSC-115"))
      const edit = {
        revision: disc.revision,
        name: "Cutting disc 115 mm x 1 mm",
        quantity: 55,
        unit: disc.unit,
        priceCents: 125,
        date: disc.date,
        note: null
      }
      const edited = yield* client.records.edit({ params: { id: disc.id }, payload: edit }).pipe(marcus)
      expect([edited.revision, edited.quantity, edited.note]).toEqual([2, 55, null])
      const same = yield* client.records.edit({ params: { id: disc.id }, payload: edit }).pipe(marcus)
      expect(same.revision).toBe(2)
      const stale = yield* client.records
        .edit({ params: { id: disc.id }, payload: { ...edit, quantity: 40 } })
        .pipe(marcus, Effect.flip)
      expect(stale._tag === "RecordChanged" ? stale.record.quantity : stale._tag).toBe(55)
      const viewer = yield* client.records
        .edit({ params: { id: disc.id }, payload: { ...edit, revision: 2, quantity: 1 } })
        .pipe(as("mem_priya"), Effect.flip)
      expect(viewer._tag).toBe("Forbidden")
      // The search index follows the edit.
      const found = yield* client.records.page(page("x 1 mm cutting")).pipe(marcus)
      expect(Arr.map(found.data, (record) => record.code)).toEqual(["DSC-115"])

      // Another organization: none of it.
      expect((yield* client.records.page(page("")).pipe(as("mem_tom"))).total).toBe(0)
      expect((yield* client.records.page(page("bracket")).pipe(as("mem_tom"))).total).toBe(0)
      const elsewhere = yield* client.records
        .edit({ params: { id: disc.id }, payload: { ...edit, revision: 2 } })
        .pipe(as("mem_tom"), Effect.flip)
      expect(elsewhere._tag).toBe("RecordNotFound")
    })
  )
})
