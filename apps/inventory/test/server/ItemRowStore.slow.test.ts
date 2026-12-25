/**
 * The ItemRows port on fresh local D1, held to its memory twin: one table of cases, each run over both, and what
 * each organization holds afterwards read from each and compared.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { TestDatabase } from "./support/app.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const organizations = [prairie, northline] as const
const firstImport = ImportId.make("00000000-0000-4000-8000-000000000001")
const secondImport = ImportId.make("00000000-0000-4000-8000-000000000002")
const thirdImport = ImportId.make("00000000-0000-4000-8000-000000000003")
const asFirst = '{"sku":"BLT-0042","name":"Steel Bolt","unitCost":"3"}'
const asSecond = '{"sku":"BLT-0042","name":"Steel Bolt M8","unitCost":"3.25"}'
const asThird = '{"sku":"BLT-0042","name":"Steel Bolt M8 zinc","unitCost":"3.40"}'
// The record after a person's edit, which also says where the item is kept.
const asEdited =
  '{"sku":"BLT-0042","name":"Steel Bolt, zinc plated","unitCost":"3.10","description":null,"category":"Components","uom":"EA","quantityOnHand":4,"reorderPoint":null,"stocking":{"kind":"Active"},"lotTracked":false,"tags":[],"firstReceivedOn":null,"dimensions":null,"vendors":[]}'

/** An item whose record someone changed, and whose change stands: who and when. */
type Change = { readonly item: string; readonly by: string; readonly at: string }

/**
 * What one organization holds of the case's items: rows by item, the change that stands on each row that has one, copies
 * in the order written, marks sorted.
 */
type Held = {
  readonly rows: ReadonlyArray<ItemRow>
  readonly changes: ReadonlyArray<Change>
  readonly copies: ReadonlyArray<ReplacedCopy>
  readonly marks: ReadonlyArray<string>
}

const byItem = Order.mapInput(Order.String, (row: ItemRow): string => row.item)

/** One item of one organization, under a SKU no other case uses, and the writes its events make. */
const itemOf = (of: { readonly organizationId: string; readonly sku: string }) => {
  const item = `${of.organizationId}/${of.sku}`
  const at = (seq: number) => WritePlace.make({ stream: `Item/${item}`, seq })
  const created = (seq: number) =>
    ItemRowWrite.cases.Created.make({
      place: at(seq),
      at: DateTime.makeUnsafe("2026-12-15T00:00:00Z"),
      row: ItemRow.make({
        item,
        organizationId: of.organizationId,
        createdBy: "mem_dana",
        importId: firstImport,
        confirm: "confirm-1",
        row: 2,
        part: 0,
        fields: asFirst,
        version: "v1"
      })
    })
  const replaced = (r: {
    readonly seq: number
    readonly importId: ImportId
    readonly was: string
    readonly wasVersion: string
    readonly fields: string
    readonly version: string
  }) =>
    ItemRowWrite.cases.Replaced.make({
      place: at(r.seq),
      at: DateTime.makeUnsafe("2026-12-18T09:00:00Z"),
      fields: r.fields,
      version: r.version,
      copy: ReplacedCopy.make({
        item,
        importId: r.importId,
        confirm: `confirm-of-${r.importId}`,
        by: "mem_marcus",
        fields: r.was,
        version: r.wasVersion,
        replacedBy: r.version,
        restored: false
      })
    })
  const restored = (r: {
    readonly seq: number
    readonly importId: ImportId
    readonly fields: string
    readonly version: string
  }) =>
    ItemRowWrite.cases.Restored.make({
      place: at(r.seq),
      item,
      importId: r.importId,
      fields: r.fields,
      version: r.version
    })
  const removed = (seq: number) => ItemRowWrite.cases.Removed.make({ place: at(seq), item })
  const edited = (e: {
    readonly seq: number
    readonly fields: string
    readonly aisle: string
    readonly version: string
  }) =>
    ItemRowWrite.cases.Edited.make({
      place: at(e.seq),
      item,
      by: "mem_dana",
      at: DateTime.makeUnsafe("2026-12-19T13:00:00Z"),
      audit: O.some(EditAudit.make({ operator: "Casey" })),
      fields: e.fields,
      aisle: e.aisle,
      version: e.version
    })
  const secondOverFirst = { importId: secondImport, was: asFirst, wasVersion: "v1", fields: asSecond, version: "v2" }
  return { item, created, replaced, restored, removed, edited, secondOverFirst }
}

/** One call of `write`: one organization's writes, of one item or several, as `ItemRows` hands a batch of its key. */
type Call = { readonly organizationId: string; readonly writes: ReadonlyArray<ItemRowWrite> }
const ofPrairie = (writes: ReadonlyArray<ItemRowWrite>): Call => ({ organizationId: prairie, writes })
const ofNorthline = (writes: ReadonlyArray<ItemRowWrite>): Call => ({ organizationId: northline, writes })

type Case = {
  readonly name: string
  /** The calls of `write`, in order; `sku` makes every SKU of the case its own. */
  readonly calls: (sku: (name: string) => string) => ReadonlyArray<Call>
  /** What is checked beyond the twin's answer, on the D1 store's holdings by organization. */
  readonly holds?: (held: { readonly prairie: Held; readonly northline: Held }) => void
}

const nothing: Held = { rows: [], changes: [], copies: [], marks: [] }

const cases: ReadonlyArray<Case> = [
  {
    name: "an empty call writes nothing, and nothing is read",
    calls: () => [ofPrairie([])],
    holds: (held) => expect(held).toEqual({ prairie: nothing, northline: nothing })
  },
  {
    name: "a create handed twice, in one call and in two, writes one row and one mark",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      return [ofPrairie([bolt.created(1), bolt.created(1)]), ofPrairie([bolt.created(1)])]
    },
    holds: (held) => {
      expect([held.prairie.rows.length, held.prairie.marks.length]).toEqual([1, 1])
      expect(held.northline).toEqual(nothing)
    }
  },
  {
    name: "a replace handed twice keeps one copy holding what was there, and a create handed again writes nothing over it",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const replace = bolt.replaced({ seq: 2, ...bolt.secondOverFirst })
      return [ofPrairie([bolt.created(1)]), ofPrairie([replace]), ofPrairie([bolt.created(1), replace])]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => row.version)).toEqual(["v2"])
      expect(A.map(held.prairie.copies, (copy) => [copy.fields, copy.version, copy.replacedBy])).toEqual([
        [asFirst, "v1", "v2"]
      ])
    }
  },
  {
    name: "a replace then a restore, the whole batch handed twice, leaves the row as before and the copy restored",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const batch = [
        bolt.created(1),
        bolt.replaced({ seq: 2, ...bolt.secondOverFirst }),
        bolt.restored({ seq: 3, importId: secondImport, fields: asFirst, version: "v1" })
      ]
      return [ofPrairie(batch), ofPrairie(batch)]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.fields, row.version])).toEqual([[asFirst, "v1"]])
      expect(A.map(held.prairie.copies, (copy) => copy.restored)).toEqual([true])
      expect(held.prairie.marks.length).toBe(3)
    }
  },
  {
    name: "a replace names who confirmed it and when, and its restore brings back the edit that stood before it",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const nut = itemOf({ organizationId: prairie, sku: sku("NUT") })
      const pin = itemOf({ organizationId: prairie, sku: sku("PIN") })
      const overEdit = { importId: secondImport, was: asEdited, wasVersion: "e1", fields: asSecond, version: "v2" }
      const edited = (of: typeof bolt) => [
        of.created(1),
        of.edited({ seq: 2, fields: asEdited, aisle: "", version: "e1" })
      ]
      return [
        // Edited, replaced and put back; edited and replaced; and one replaced and put back that nobody had edited.
        ofPrairie([...edited(bolt), ...edited(nut), pin.created(1)]),
        ofPrairie([
          bolt.replaced({ seq: 3, ...overEdit }),
          nut.replaced({ seq: 3, ...overEdit }),
          pin.replaced({ seq: 2, ...pin.secondOverFirst })
        ]),
        ofPrairie([
          bolt.restored({ seq: 4, importId: secondImport, fields: asEdited, version: "e1" }),
          pin.restored({ seq: 3, importId: secondImport, fields: asFirst, version: "v1" })
        ])
      ]
    },
    holds: (held) =>
      expect(A.map(held.prairie.changes, (change) => [change.by, change.at])).toEqual([
        ["mem_dana", "2026-12-19T13:00:00.000Z"],
        ["mem_marcus", "2026-12-18T09:00:00.000Z"]
      ])
  },
  {
    name: "a restore after a later replace leaves the earlier copy unrestored",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      return [
        ofPrairie([
          bolt.created(1),
          bolt.replaced({ seq: 2, ...bolt.secondOverFirst }),
          bolt.replaced({
            seq: 3,
            importId: thirdImport,
            was: asSecond,
            wasVersion: "v2",
            fields: asThird,
            version: "v3"
          }),
          bolt.restored({ seq: 4, importId: secondImport, fields: asFirst, version: "v1" })
        ])
      ]
    },
    holds: (held) => expect(A.map(held.prairie.copies, (copy) => copy.restored)).toEqual([false, false])
  },
  {
    name: "a removal deletes the row and, handed again after a later create, deletes nothing more",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      return A.map([[bolt.created(1)], [bolt.removed(2)], [bolt.created(3)], [bolt.removed(2)]], ofPrairie)
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => row.item)).toHaveLength(1)
      expect(held.prairie.marks.length).toBe(3)
    }
  },
  {
    name: "an edit handed twice, in one call and in two, writes the record, the aisle label and the version once, with one mark and no copy",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const edit = bolt.edited({ seq: 2, fields: asEdited, aisle: "A-12", version: "e1" })
      return [ofPrairie([bolt.created(1), edit, edit]), ofPrairie([edit])]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.fields, row.aisle, row.version])).toEqual([
        [asEdited, "A-12", "e1"]
      ])
      expect(held.prairie.copies).toEqual([])
      expect(held.prairie.marks.length).toBe(2)
    }
  },
  {
    name: "a replace and its restore after an edit leave the aisle label, and the edit handed again writes nothing over them",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const edit = bolt.edited({ seq: 2, fields: asEdited, aisle: "A-12", version: "e1" })
      const replace = bolt.replaced({
        seq: 3,
        importId: secondImport,
        was: asEdited,
        wasVersion: "e1",
        fields: asSecond,
        version: "v2"
      })
      return [ofPrairie([bolt.created(1), edit]), ofPrairie([replace]), ofPrairie([edit])]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.fields, row.aisle, row.version])).toEqual([
        [asSecond, "A-12", "v2"]
      ])
      expect(A.map(held.prairie.copies, (copy) => [copy.fields, copy.version])).toEqual([[asEdited, "e1"]])
    }
  },
  {
    name: "an edit that takes the aisle label away empties it, a later create of a removed item starts with none, and an edit of an item with no row writes none",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const nut = itemOf({ organizationId: prairie, sku: sku("NUT") })
      const pin = itemOf({ organizationId: prairie, sku: sku("PIN") })
      return [
        ofPrairie([
          bolt.created(1),
          bolt.edited({ seq: 2, fields: asEdited, aisle: "A-12", version: "e1" }),
          bolt.edited({ seq: 3, fields: asEdited, aisle: "", version: "e2" }),
          nut.created(1),
          nut.edited({ seq: 2, fields: asEdited, aisle: "B-03", version: "e1" }),
          nut.removed(3),
          nut.created(4),
          pin.edited({ seq: 1, fields: asEdited, aisle: "C-01", version: "e1" })
        ])
      ]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.aisle, row.version])).toEqual([
        ["", "e2"],
        ["", "v1"]
      ])
    }
  },
  {
    name: "another organization's item under the same SKU and versions is not edited",
    calls: (sku) => {
      const same = sku("BLT")
      const ours = itemOf({ organizationId: prairie, sku: same })
      const theirs = itemOf({ organizationId: northline, sku: same })
      return [
        ofNorthline([theirs.created(1)]),
        ofPrairie([ours.created(1), ours.edited({ seq: 2, fields: asEdited, aisle: "A-12", version: "e1" })])
      ]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.aisle, row.version])).toEqual([["A-12", "e1"]])
      expect(A.map(held.northline.rows, (row) => [row.fields, row.aisle, row.version])).toEqual([[asFirst, "", "v1"]])
    }
  },
  {
    name: "another organization's item under the same SKU, import and versions is neither changed nor restored",
    calls: (sku) => {
      const same = sku("BLT")
      const ours = itemOf({ organizationId: prairie, sku: same })
      const theirs = itemOf({ organizationId: northline, sku: same })
      return [
        ofNorthline([theirs.created(1), theirs.replaced({ seq: 2, ...theirs.secondOverFirst })]),
        ofPrairie([ours.created(1), ours.replaced({ seq: 2, ...ours.secondOverFirst })]),
        ofPrairie([ours.restored({ seq: 3, importId: secondImport, fields: asFirst, version: "v1" })])
      ]
    },
    holds: (held) => {
      expect(A.map(held.prairie.copies, (copy) => copy.restored)).toEqual([true])
      expect(A.map(held.northline.copies, (copy) => copy.restored)).toEqual([false])
      expect(A.map(held.northline.rows, (row) => row.version)).toEqual(["v2"])
    }
  },
  {
    name: "two items' writes in one call, each item's in order, and the call handed again over a later one it overlaps, write each place once",
    calls: (sku) => {
      const bolt = itemOf({ organizationId: prairie, sku: sku("BLT") })
      const nut = itemOf({ organizationId: prairie, sku: sku("NUT") })
      const first = [bolt.created(1), nut.created(1), bolt.replaced({ seq: 2, ...bolt.secondOverFirst })]
      const nutGone = nut.removed(2)
      const later = [nutGone, bolt.restored({ seq: 3, importId: secondImport, fields: asFirst, version: "v1" })]
      return [ofPrairie(first), ofPrairie(later), ofPrairie([...first, nutGone])]
    },
    holds: (held) => {
      expect(A.map(held.prairie.rows, (row) => [row.fields, row.version])).toEqual([[asFirst, "v1"]])
      expect(A.map(held.prairie.copies, (copy) => copy.restored)).toEqual([true])
      expect(held.prairie.marks.length).toBe(5)
      expect(held.northline).toEqual(nothing)
    }
  }
]

class StoredCopy extends S.Opaque<StoredCopy, { readonly brand: unique symbol }>()(
  S.Struct({ ...ReplacedCopy.fields, restored: S.BooleanFromBit }).annotate({
    description: "A copy as itemRowCopy stores it: restored as 0 or 1, read as a boolean"
  })
) {}

class StoredMark extends S.Opaque<StoredMark, { readonly brand: unique symbol }>()(
  S.Struct({ stream: S.String, seq: S.Int }).annotate({ description: "An ItemRows marker's place" })
) {}

class StoredChange extends S.Opaque<StoredChange, { readonly brand: unique symbol }>()(
  S.Struct({ item: S.String, by: S.String, at: S.String }).annotate({
    description: "The change that stands on a stored item"
  })
) {}

const rowDatabase = ItemRowStoreD1.pipe(Layer.provideMerge(TestDatabase))

/** What the D1 store holds of `items` for one organization. */
const heldOnD1 = Effect.fn("ItemRowStoreTest.heldOnD1")(function* (of: {
  readonly organizationId: string
  readonly items: ReadonlyArray<string>
}): Effect.fn.Return<Held, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const { organizationId, items } = of
  if (A.isReadonlyArrayEmpty(items)) return nothing
  const rows = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: ItemRow,
    execute: () => sql`SELECT item, organizationId, createdBy, importId, confirm, sourceRow AS row,
        sourcePart AS part, fields, version, aisle
      FROM itemRow WHERE organizationId = ${organizationId} AND item IN ${sql.in(items)} ORDER BY item`
  })(undefined)
  const changes = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredChange,
    execute: () => sql`SELECT item, changedById AS "by", changedAt AS "at" FROM itemRow
      WHERE organizationId = ${organizationId} AND item IN ${sql.in(items)} AND changedById IS NOT NULL ORDER BY item`
  })(undefined)
  const copies = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredCopy,
    execute: () => sql`SELECT item, importId, confirm, replacedById AS "by", fields, version, replacedBy, restored
      FROM itemRowCopy WHERE organizationId = ${organizationId} AND item IN ${sql.in(items)} ORDER BY rowid`
  })(undefined)
  const marks = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredMark,
    execute: () => sql`SELECT stream, seq FROM projectionMarker
      WHERE organizationId = ${organizationId} AND projection = 'ItemRows' AND importId IN ${sql.in(items)}`
  })(undefined)
  return {
    rows,
    changes: A.map(changes, (change) => Struct.assign(change, {})),
    copies: A.map(copies, (copy) => ReplacedCopy.make(Struct.assign(copy, {}))),
    marks: A.sort(
      A.map(marks, (mark) => `${mark.stream}:${mark.seq}`),
      Order.String
    )
  }
})

/** What the twin holds of `items` for one organization, read the same way. */
const heldInMemory = Effect.fn("ItemRowStoreTest.heldInMemory")(function* (of: {
  readonly ref: Context.Service.Shape<typeof ItemRowsMemory>["ref"]
  readonly organizationId: string
  readonly items: ReadonlyArray<string>
}): Effect.fn.Return<Held> {
  const state = yield* Ref.get(of.ref)
  const ours = A.filter(of.items, Str.startsWith(`${of.organizationId}/`))
  const has = (item: string) => A.contains(ours, item)
  return {
    rows: state.rows.pipe(
      HashMap.values,
      A.fromIterable,
      A.filter((row) => has(row.item)),
      A.sort(byItem)
    ),
    changes: state.standing.pipe(
      HashMap.toEntries,
      A.filter(([item]) => has(item)),
      A.flatMap(([item, { changed }]) =>
        changed.pipe(
          O.map(({ at, by }): Change => ({ item, by, at: DateTime.formatIso(at) })),
          O.toArray
        )
      ),
      A.sort(Order.mapInput(Order.String, (change: Change) => change.item))
    ),
    copies: A.filter(state.copies, (copy) => has(copy.item)),
    marks: state.marks.pipe(
      A.fromIterable,
      A.filter((mark) => A.some(ours, (item) => mark.stream === `Item/${item}`)),
      A.map((mark) => `${mark.stream}:${mark.seq}`),
      A.sort(Order.String)
    )
  }
})

layer(rowDatabase)("ItemRowStore on D1, against its twin", (it) => {
  it.effect(
    "an edit, its Activity line, search index, legacy attribution and marker commit together",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      Layer.Success<typeof rowDatabase>
    > {
      const store = yield* ItemRowStore
      const sql = yield* SqlClient.SqlClient
      const bolt = itemOf({ organizationId: prairie, sku: "BLT-0042" })
      const edit = bolt.edited({ seq: 2, fields: asEdited, aisle: "A-12", version: "e1" })
      yield* sql`INSERT INTO importDraft (id,organizationId,actorId,actorName,fileName,headJson,rowCount,status,createdAt)
      VALUES (${firstImport},${prairie},'mem_dana','Dana Whitfield','bolt.csv','{}',1,'Imported','2026-12-15T00:00:00.000Z')`
      yield* sql`INSERT INTO importBatch (id,organizationId,importId,confirmedById,confirmedByName,confirmedAt)
      VALUES ('confirm-1',${prairie},${firstImport},'mem_dana','Dana Whitfield','2026-12-15T00:00:00.000Z')`
      yield* sql`INSERT INTO item (id,organizationId,sku,skuKey,name,category,uom,unitCost,importId,batchId,sourceRow,createdById,createdBy,createdAt)
      VALUES ('original',${prairie},'BLT-0042','BLT-0042','Steel Bolt','Components','EA','3',${firstImport},'confirm-1',2,'mem_dana','Dana Whitfield','2026-12-15T00:00:00.000Z')`
      const lines = sql`SELECT * FROM activity WHERE action = 'ItemEdited' AND organizationId = ${prairie} AND createdAt = '2026-12-19T13:00:00.000Z' ORDER BY rowid`
      const mirror = sql`SELECT name, aisleLabel, revision, updatedById, updatedBy, updatedAt FROM item WHERE organizationId = ${prairie} AND id = 'original'`
      yield* store.write([bolt.created(1)], prairie)
      // No matching member means a NULL actorName. The audit constraint must roll back even the search trigger.
      const invalid = ItemRowWrite.cases.Edited.make(Struct.assign(edit, { by: "mem_elena" }))
      const read5 = yield* Effect.flip(store.write([invalid], prairie)).pipe(Effect.orDie)
      expect(read5).toMatchObject({ during: "Write" })
      const read1 =
        yield* sql`SELECT revision, version FROM itemRow WHERE organizationId = ${prairie} AND item = ${bolt.item}`
      expect(read1).toEqual([{ revision: 1, version: "v1" }])
      const read2 =
        yield* sql`SELECT name FROM itemRowSearch WHERE rowid IN (SELECT rowid FROM itemRow WHERE item = ${bolt.item})`
      expect(read2).toEqual([{ name: "Steel Bolt" }])
      const read3 =
        yield* sql`SELECT seq FROM projectionMarker WHERE projection = 'ItemRows' AND stream = ${edit.place.stream}`
      expect(read3).toEqual([{ seq: 1 }])
      const read6 = yield* lines
      expect(read6).toEqual([])
      yield* store.write([edit, edit], prairie)
      yield* store.write([edit], prairie)
      const at = "2026-12-19T13:00:00.000Z"
      const name = "Steel Bolt, zinc plated"
      const original = yield* lines
      expect(original).toEqual([
        {
          id: expect.any(String),
          organizationId: prairie,
          actorId: "mem_dana",
          actorName: "Dana Whitfield",
          action: "ItemEdited",
          detail: "",
          agent: null,
          createdAt: at,
          reference: null,
          operator: "Casey",
          pressId: null,
          fact: '{"_tag":"ItemEdited","sku":"BLT-0042","name":"Steel Bolt, zinc plated"}'
        }
      ])
      expect(A.every(original, (line) => S.is(ActivityId)(line["id"]))).toBe(true)
      const read7 = yield* mirror
      expect(read7).toEqual([
        { name, aisleLabel: "A-12", revision: 2, updatedById: "mem_dana", updatedBy: "Dana Whitfield", updatedAt: at }
      ])
      const changed = yield* sql`SELECT changedById, changedBy, changedAt FROM itemRow
        WHERE organizationId = ${prairie} AND item = ${bolt.item}`
      expect(changed).toEqual([{ changedById: "mem_dana", changedBy: "Dana Whitfield", changedAt: at }])
      // The search index holds the item once, under its new name, and a search for that name finds it.
      const indexed = yield* sql`SELECT name FROM itemRowSearch
        WHERE rowid IN (SELECT rowid FROM itemRow WHERE item = ${bolt.item})`
      expect(indexed).toEqual([{ name }])
      const searched = yield* sql`SELECT name FROM itemRowSearch
        WHERE itemRowSearch MATCH '"zinc plated"' AND organizationId = ${prairie} AND item = ${bolt.item}`
      expect(searched).toEqual([{ name }])
      const missing = itemOf({ organizationId: prairie, sku: "PIN-0001" })
      yield* store.write([missing.edited({ seq: 1, fields: asEdited, aisle: "", version: "missing" })], prairie)
      const historical = ItemRowWrite.cases.Edited.make(
        Struct.assign(edit, {
          place: WritePlace.make({ stream: edit.place.stream, seq: 3 }),
          version: "old",
          fields: Str.replace(asEdited, name, "Cast bolt"),
          audit: O.none(),
          aisle: ""
        })
      )
      yield* store.write([historical, edit], prairie)
      const read8 = yield* lines
      expect(read8).toEqual(original)
      // An edit recorded before the projection owned its line was mirrored by the legacy edit: the row alone moves.
      const read9 = yield* mirror
      expect(read9).toMatchObject([{ name, revision: 2, aisleLabel: "A-12" }])
      const again = ItemRowWrite.cases.Edited.make(
        Struct.assign(edit, {
          place: WritePlace.make({ stream: edit.place.stream, seq: 4 }),
          version: "e2",
          audit: O.some(EditAudit.make({ operator: "" }))
        })
      )
      yield* store.write([again, historical, edit], prairie)
      const both = yield* lines
      expect(A.map(both, (line) => line["fact"])).toEqual(
        A.replicate('{"_tag":"ItemEdited","sku":"BLT-0042","name":"Steel Bolt, zinc plated"}', 2)
      )
      expect(A.dedupe(A.map(both, (line) => line["id"]))).toHaveLength(2)
      expect(A.map(both, (line) => line["operator"])).toEqual(["Casey", null])
      const read10 = yield* mirror
      expect(read10).toMatchObject([{ name, revision: 3 }])
      // A rebuild clears the markers and replays: the lines it kept say both owned edits are mirrored already.
      yield* sql`DELETE FROM projectionMarker WHERE projection = 'ItemRows' AND organizationId = ${prairie}`
      yield* store.write([again, historical, edit], prairie)
      const read11 = yield* lines
      expect(read11).toEqual(both)
      const read12 = yield* mirror
      expect(read12).toMatchObject([{ name, revision: 3 }])
      const theirs = itemOf({ organizationId: northline, sku: "BLT-0042" })
      const otherEdit = ItemRowWrite.cases.Edited.make(
        Struct.assign(
          theirs.edited({
            seq: 2,
            fields: asEdited,
            aisle: "N",
            version: "north"
          }),
          { by: "mem_elena" }
        )
      )
      yield* store.write([theirs.created(1), otherEdit, otherEdit], northline)
      const read4 =
        yield* sql`SELECT actorName FROM activity WHERE organizationId = ${northline} AND action = 'ItemEdited'`
      expect(read4).toEqual([{ actorName: "Elena Sokolova" }])
      const read13 = yield* lines
      expect(read13).toEqual(both)
      const read14 = yield* mirror
      expect(read14).toMatchObject([{ name, revision: 3 }])
    })
  )

  for (const testCase of cases) {
    it.effect(
      testCase.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        SqlError.SqlError | S.SchemaError | StorageUnavailable,
        Layer.Success<typeof rowDatabase> | Scope.Scope
      > {
        const d1 = yield* ItemRowStore
        const memory = yield* Layer.build(itemRowsMemory)
        const twin = Context.get(memory, ItemRowStore)
        const { ref } = Context.get(memory, ItemRowsMemory)
        const run = yield* Effect.sync(() => Str.slice(0, 8)(SecureRandom.uuidV4Unsafe()))
        const calls = testCase.calls((name) => `${name}-${run}`)
        for (const call of calls) {
          yield* twin.write(call.writes, call.organizationId)
          yield* d1.write(call.writes, call.organizationId)
        }
        const items = A.dedupe(
          A.flatMap(calls, (call) =>
            A.map(call.writes, (w) =>
              ItemRowWrite.match(w, {
                Created: (c) => c.row.item,
                Replaced: (r) => r.copy.item,
                Restored: (r) => r.item,
                Removed: (r) => r.item,
                Edited: (e) => e.item
              })
            )
          )
        )
        const held = { prairie: nothing, northline: nothing }
        for (const organizationId of organizations) {
          const actual = yield* heldOnD1({
            organizationId,
            items: A.filter(items, Str.startsWith(`${organizationId}/`))
          })
          const expected = yield* heldInMemory({ ref, organizationId, items })
          expect(actual).toEqual(expected)
          // The versions the confirm planner stages: each item's row of this organization, as the twin reads them.
          const versionsOnD1 = yield* d1.versions(items, organizationId)
          const versionsInMemory = yield* twin.versions(items, organizationId)
          const sortedEntries = (versions: HashMap.HashMap<string, string>): ReadonlyArray<readonly [string, string]> =>
            versions.pipe(
              HashMap.toEntries,
              A.map(([item, version]) => Tuple.make(item, version)),
              A.sort(Order.mapInput(Order.String, (entry: readonly [string, string]) => entry[0]))
            )
          expect(sortedEntries(versionsOnD1)).toEqual(sortedEntries(versionsInMemory))
          expect(sortedEntries(versionsOnD1)).toEqual(A.map(actual.rows, (row) => [row.item, row.version]))
          held[organizationId === prairie ? "prairie" : "northline"] = actual
        }
        testCase.holds?.(held)
      })
    )
  }

  it.effect(
    "a call under one organization with another organization's item dies on both, and neither writes any of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError,
      Layer.Success<typeof rowDatabase> | Scope.Scope
    > {
      const d1 = yield* ItemRowStore
      const memory = yield* Layer.build(itemRowsMemory)
      const twin = Context.get(memory, ItemRowStore)
      const { ref } = Context.get(memory, ItemRowsMemory)
      const run = yield* Effect.sync(() => Str.slice(0, 8)(SecureRandom.uuidV4Unsafe()))
      const ours = itemOf({ organizationId: prairie, sku: `BLT-${run}` })
      const theirs = itemOf({ organizationId: northline, sku: `BLT-${run}` })
      const mixed = [ours.created(1), theirs.created(1)]
      const onTwin = yield* Effect.exit(twin.write(mixed, prairie))
      const onD1 = yield* Effect.exit(d1.write(mixed, prairie))
      expect([Exit.hasDies(onTwin), Exit.hasDies(onD1)]).toEqual([true, true])
      for (const organizationId of organizations) {
        const items = [ours.item, theirs.item]
        const actual = yield* heldOnD1({ organizationId, items: A.filter(items, Str.startsWith(`${organizationId}/`)) })
        expect(actual).toEqual(nothing)
        const inMemory = yield* heldInMemory({ ref, organizationId, items })
        expect(inMemory).toEqual(nothing)
      }
    })
  )
})
