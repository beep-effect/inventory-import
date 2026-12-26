/**
 * Writes one organization's ItemRows changes for one or more items in one atomic D1 batch. Each write
 * checks for its event marker and inserts that marker last, so replaying an event writes its rows once.
 * The projection owns `itemRow` and `itemRowCopy`. Each statement scopes its rows to the organization first.
 *
 * **Details**
 *
 * decision: 2026-11-29-move-3-which-tables-item-rows-writes
 *
 * decision: 2026-12-03-item-rows-is-keyed-by-the-organization
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, exists, notExists, sql } from "drizzle-orm"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { editLineId, onlyOfOrganization } from "@inventory/catalog-domain/Item/ItemRowWrite.rules"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite, itemOfWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ItemValues } from "@inventory/catalog-domain/Item/values/ItemValues.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId, MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DisplayName } from "@inventory/kernel/Text"

import { item as legacy } from "./Item.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { activityColumns } from "./internal/auditLine.ts"
import { columnsOfEdit, editColumns } from "./internal/editColumns.ts"
import { $I } from "./internal/identity.ts"
import { memberNameOf } from "./internal/memberName.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { marking, unmarked } from "./internal/projectionMarkers.ts"
import { storageRefused } from "./internal/storage.ts"

type LookupError = S.SchemaError | D1Error

const projection = "ItemRows"

class VersionsAsked extends S.Opaque<VersionsAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: ItemRow.fields.organizationId,
    items: piece(ItemInstance).pipe(S.annotateKey({ description: "One piece of the items asked, as one bound value" }))
  }).pipe(
    $I.annotate("VersionsAsked", { description: "One organization and one piece of the items whose versions are read" })
  )
) {}

class VersionRow extends S.Opaque<VersionRow, { readonly brand: unique symbol }>()(
  S.Struct({ item: ItemRow.fields.item, version: ItemRow.fields.version }).pipe(
    $I.annotate("VersionRow", {
      description: "An item's row and the version it is on"
    })
  )
) {}

/** The most items one read names: each piece is one bound value json_each reads, so D1's bound-parameter limit holds. */
const mostAsked = 500

class WriteAt extends S.Opaque<WriteAt, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, place: WritePlace, item: ItemRow.fields.item }).pipe(
    $I.annotate("WriteAt", {
      description: "Where a write of the projection is: its organization, the event it comes from and its item"
    })
  )
) {}
declare namespace WriteAt {
  /** `WriteAt` as a statement binds it. */
  export interface Encoded {
    readonly organizationId: string
    readonly place: WritePlace.Encoded
    readonly item: ItemRow.Encoded["item"]
  }
}

/**
 * ItemRowStore over the D1 binding.
 *
 * **Details**
 *
 * The organization of every write is the call's, the key `ItemRows` handed the batch under. The writes run in the
 * order given, so two writes of one item in one call apply one after the other, each against what the one before it
 * left. The marker still names the item in `importId`, as the rows written under the first version left it.
 *
 * **Gotchas**
 *
 * A call with a write whose item's instance names another organization, or a create whose row does, dies before any
 * statement runs: it is a routing defect, and writing it would put one organization's row under another.
 *
 * @category layers
 */
export const ItemRowStoreD1: Layer.Layer<ItemRowStore, never, D1Client.D1Client | D1> = Layer.effect(
  ItemRowStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1

    const findVersions = SqlSchema.findAll({
      Request: VersionsAsked,
      Result: VersionRow,
      execute: ({ organizationId, items }) =>
        query((db) =>
          db
            .select({ item: itemRow.item, version: itemRow.version })
            .from(itemRow)
            .where(
              and(
                eq(itemRow.organizationId, organizationId),
                // One bound value for a piece of up to 500 items, read back by SQLite's json_each.
                sql`${itemRow.item} IN (SELECT value FROM json_each(${items}))`
              )
            )
        )
    })

    const item = (at: WriteAt.Encoded) => and(eq(itemRow.organizationId, at.organizationId), eq(itemRow.item, at.item))
    // Not written yet: no marker of this projection for the event. Every statement of a write is guarded by it, so an
    // event handed twice writes once.
    const fresh = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: WriteAt.Encoded }) =>
      unmarked({ db, projection, at })

    const author = { at: WriteAt, by: MemberId, committed: D1Instant }
    // What a replace and an edit both write: the record and the version it made, one more revision, and who made it and
    // when.
    const recorded = { ...author, fields: ItemRow.fields.fields, version: ItemRow.fields.version }
    const changedTo = (r: {
      readonly db: DrizzleBuilders
      readonly write: {
        readonly at: WriteAt.Encoded
        readonly by: string
        readonly committed: string
        readonly fields: string
        readonly version: string
      }
      readonly label: { readonly aisle?: string }
    }) =>
      r.db
        .update(itemRow)
        .set({
          ...r.label,
          fields: r.write.fields,
          version: r.write.version,
          revision: sql`${itemRow.revision} + 1`,
          changedById: r.write.by,
          changedBy: memberNameOf({ db: r.db, organizationId: r.write.at.organizationId, by: r.write.by }),
          changedAt: r.write.committed
        })
        .where(and(item(r.write.at), fresh({ db: r.db, at: r.write.at })))
    const replace = yield* Drizzle.statement({
      Request: S.Struct(recorded),
      Result: NoRows,
      build: ({ request, db }) => changedTo({ db, write: request, label: {} })
    })
    // A person's edit: the record, the aisle label and the version it made. A replace and a restore leave the label.
    const edit = yield* Drizzle.statement({
      Request: S.Struct({ ...recorded, aisle: ItemRow.fields.aisle }),
      Result: NoRows,
      build: ({ request, db }) => changedTo({ db, write: request, label: Struct.pick(request, ["aisle"]) })
    })
    // Read from the row just updated. A missing row produces no line, whereas a missing member fails the batch.
    const editedLine = yield* Drizzle.statement({
      Request: S.Struct({ ...author, id: ActivityId, operator: S.OptionFromNullOr(DisplayName) }),
      Result: NoRows,
      build: ({ request: { at, by, committed, id, operator }, db }) =>
        db
          .insert(activity)
          .select(
            db
              .select(
                activityColumns(
                  {
                    activity: id,
                    org: at.organizationId,
                    actor: by,
                    name: memberNameOf({ db, organizationId: at.organizationId, by }),
                    operator,
                    at: committed
                  },
                  {
                    action: sql`'ItemEdited'`.as("action"),
                    detail: sql`''`.as("detail"),
                    fact: sql`json_object('_tag', 'ItemEdited', 'sku', json_extract(${itemRow.fields}, '$.sku'), 'name', json_extract(${itemRow.fields}, '$.name'))`.as(
                      "fact"
                    )
                  }
                )
              )
              .from(itemRow)
              .where(and(item(at), fresh({ db, at })))
          )
          .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
    })
    // Confirm assigns a separate UUID to item. Its unique organization and SKU key identify the model instance. The
    // edit's Activity line outlives a rebuild of the projection, so while it is absent the edit has not been mirrored.
    const mirror = yield* Drizzle.statement({
      Request: S.Struct({ ...author, line: ActivityId, sku: ItemFields.fields.sku, columns: S.Struct(editColumns) }),
      Result: NoRows,
      build: ({ request: { at, by, committed, line, sku, columns }, db }) =>
        db
          .update(legacy)
          .set({
            ...columns,
            revision: sql`${legacy.revision} + 1`,
            updatedById: by,
            updatedBy: memberNameOf({ db, organizationId: at.organizationId, by }),
            updatedAt: committed
          })
          .where(
            and(
              eq(legacy.organizationId, at.organizationId),
              eq(legacy.skuKey, sku),
              eq(sql`${legacy.organizationId} || '/' || ${legacy.skuKey}`, at.item),
              exists(
                db
                  .select({ one: sql`1` })
                  .from(itemRow)
                  .where(item(at))
              ),
              notExists(
                db
                  .select({ one: sql`1` })
                  .from(activity)
                  .where(and(eq(activity.organizationId, at.organizationId), eq(activity.id, line)))
              ),
              fresh({ db, at })
            )
          )
    })
    // A create starts the row at revision 1, created when the create was committed and changed by nobody since.
    const create = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, row: ItemRow, createdAt: D1Instant }),
      Result: NoRows,
      build: ({ request: { at, row, createdAt }, db }) =>
        db
          .insert(itemRow)
          .select(
            db
              .select({
                organizationId: sql`${at.organizationId}`.as("organizationId"),
                item: sql`${row.item}`.as("item"),
                createdBy: sql`${row.createdBy}`.as("createdBy"),
                importId: sql`${row.importId}`.as("importId"),
                confirm: sql`${row.confirm}`.as("confirm"),
                sourceRow: sql`${row.row}`.as("sourceRow"),
                sourcePart: sql`${row.part}`.as("sourcePart"),
                fields: sql`${row.fields}`.as("fields"),
                version: sql`${row.version}`.as("version"),
                aisle: sql`${row.aisle}`.as("aisle"),
                createdAt: sql`${createdAt}`.as("createdAt"),
                revision: sql`1`.as("revision"),
                changedById: sql`NULL`.as("changedById"),
                changedBy: sql`NULL`.as("changedBy"),
                changedAt: sql`NULL`.as("changedAt")
              })
              .from(sql`(SELECT 1)`)
              .where(fresh({ db, at }))
          )
          .onConflictDoUpdate({
            target: [itemRow.organizationId, itemRow.item],
            set: {
              createdBy: sql`excluded.createdBy`,
              importId: sql`excluded.importId`,
              confirm: sql`excluded.confirm`,
              sourceRow: sql`excluded.sourceRow`,
              sourcePart: sql`excluded.sourcePart`,
              fields: sql`excluded.fields`,
              version: sql`excluded.version`,
              aisle: sql`excluded.aisle`,
              createdAt: sql`excluded.createdAt`,
              revision: sql`excluded.revision`,
              changedById: sql`excluded.changedById`,
              changedBy: sql`excluded.changedBy`,
              changedAt: sql`excluded.changedAt`
            }
          })
    })
    // The copy also keeps who had changed the row before the replace, read from the row, so it goes before the replace.
    const keepCopy = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, copy: S.Struct({ ...ReplacedCopy.fields, restored: S.BooleanFromBit }) }),
      Result: NoRows,
      build: ({ request: { at, copy }, db }) => {
        const ofRow = (column: AnySQLiteColumn) => sql`(${db.select({ was: column }).from(itemRow).where(item(at))})`
        return db
          .insert(itemRowCopy)
          .select(
            db
              .select({
                organizationId: sql`${at.organizationId}`.as("organizationId"),
                item: sql`${at.item}`.as("item"),
                stream: sql`${at.place.stream}`.as("stream"),
                seq: sql`${at.place.seq}`.as("seq"),
                importId: sql`${copy.importId}`.as("importId"),
                confirm: sql`${copy.confirm}`.as("confirm"),
                replacedById: sql`${copy.by}`.as("replacedById"),
                fields: sql`${copy.fields}`.as("fields"),
                version: sql`${copy.version}`.as("version"),
                replacedBy: sql`${copy.replacedBy}`.as("replacedBy"),
                restored: sql`${copy.restored}`.as("restored"),
                changedById: ofRow(itemRow.changedById).as("changedById"),
                changedBy: ofRow(itemRow.changedBy).as("changedBy"),
                changedAt: ofRow(itemRow.changedAt).as("changedAt")
              })
              .from(sql`(SELECT 1)`)
              .where(fresh({ db, at }))
          )
          .onConflictDoNothing({
            target: [itemRowCopy.organizationId, itemRowCopy.item, itemRowCopy.stream, itemRowCopy.seq]
          })
      }
    })
    // The copy a restore puts back: of that item and import, whose replace made the version the row is on.
    const copyBack = (r: {
      readonly db: DrizzleBuilders
      readonly at: WriteAt.Encoded
      readonly importId: string
      readonly restored: 0 | 1
    }) =>
      and(
        eq(itemRowCopy.organizationId, r.at.organizationId),
        eq(itemRowCopy.item, r.at.item),
        eq(itemRowCopy.importId, r.importId),
        eq(itemRowCopy.restored, r.restored),
        eq(itemRowCopy.replacedBy, sql`(${r.db.select({ version: itemRow.version }).from(itemRow).where(item(r.at))})`)
      )
    // The copy is marked against the version the row is on before the restore.
    const markRestored = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, importId: ItemRow.fields.importId }),
      Result: NoRows,
      build: ({ request: { at, importId }, db }) =>
        db
          .update(itemRowCopy)
          .set({ restored: 1 })
          .where(and(copyBack({ db, at, importId, restored: 0 }), fresh({ db, at })))
    })
    // The record goes back, and with it who had changed the item before the replace: the restore's own event names
    // nobody. Read from the copy just marked, while the row is still on the version that copy's replace made.
    const putBack = yield* Drizzle.statement({
      Request: S.Struct({
        at: WriteAt,
        importId: ItemRow.fields.importId,
        fields: ItemRow.fields.fields,
        version: ItemRow.fields.version
      }),
      Result: NoRows,
      build: ({ request: { at, importId, fields, version }, db }) => {
        const ofCopy = (column: AnySQLiteColumn) =>
          sql`(${db
            .select({ was: column })
            .from(itemRowCopy)
            .where(copyBack({ db, at, importId, restored: 1 }))
            .limit(1)})`
        return db
          .update(itemRow)
          .set({
            fields,
            version,
            revision: sql`${itemRow.revision} + 1`,
            changedById: ofCopy(itemRowCopy.changedById),
            changedBy: ofCopy(itemRowCopy.changedBy),
            changedAt: ofCopy(itemRowCopy.changedAt)
          })
          .where(and(item(at), fresh({ db, at })))
      }
    })
    const remove = yield* Drizzle.statement({
      Request: WriteAt,
      Result: NoRows,
      build: ({ request: at, db }) => db.delete(itemRow).where(and(item(at), fresh({ db, at })))
    })
    const mark = yield* Drizzle.statement({
      Request: WriteAt,
      Result: NoRows,
      build: ({ request: at, db }) => marking({ db, projection, at, key: at.item })
    })

    const statementsOf: {
      (organizationId: string): (write: ItemRowWrite) => ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
    } = dual(
      2,
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> => {
        const at = WriteAt.make({ organizationId, place: write.place, item: itemOfWrite(write) })
        const made = ItemRowWrite.match(write, {
          Created: ({ row, at: createdAt }) => [create({ at, row, createdAt })],
          Replaced: ({ copy, fields, version, at: committed }) => [
            keepCopy({ at, copy }),
            replace({ at, by: MemberId.make(copy.by), committed, fields, version })
          ],
          // The copy is marked against the version the row is on before the restore, so it goes first.
          Restored: ({ importId, fields, version }) => [
            markRestored({ at, importId }),
            putBack({ at, importId, fields, version })
          ],
          Removed: () => [remove(at)],
          Edited: (w) => {
            const { fields, aisle, version } = w
            const who = { at, by: MemberId.make(w.by), committed: w.at }
            // An edit recorded before the projection owned its line was mirrored and audited by the legacy edit: it
            // writes the row alone. An owned edit is mirrored before its line is written, and only while that line
            // is absent, so a replay after a rebuild that cleared the markers moves no revision twice.
            return [
              edit({ ...who, fields, aisle, version }),
              ...A.flatMap(O.toArray(w.audit), ({ operator }) => {
                const id: Effect.Effect<ActivityId> = O.match(editLineId(w), {
                  onNone: () =>
                    Effect.die(Invariant.make({ message: "ItemRowStore.write: an edit's place gave no Activity id" })),
                  onSome: Effect.succeed
                })
                const record = ItemFields.FromJson.decodeEffect(fields).pipe(
                  Effect.catchTag("SchemaError", () =>
                    Effect.die(Invariant.make({ message: "ItemRowStore.write: an edit's record did not decode" }))
                  )
                )
                return [
                  id.pipe(
                    Effect.zip(record),
                    Effect.flatMap(([line, values]) =>
                      mirror({
                        ...who,
                        line,
                        sku: values.sku,
                        columns: columnsOfEdit(
                          Struct.assign(ItemValues.make(values), {
                            aisleLabel: O.liftPredicate(aisle, Str.isNonEmpty)
                          })
                        )
                      })
                    )
                  ),
                  id.pipe(
                    Effect.flatMap((line) =>
                      editedLine({ ...who, id: line, operator: DisplayName.decodeOption(operator) })
                    )
                  )
                ]
              })
            ]
          }
        })
        return [...made, mark(at)]
      }
    )

    const write: ItemRowStoreShape["write"] = dual(
      2,
      Effect.fn("ItemRowStore.write")(
        function* (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.fn.Return<void, D1Error> {
          yield* onlyOfOrganization(self, organizationId)
          yield* batch(A.flatMap(self, (w) => statementsOf(w, organizationId)))
        },
        storageRefused({ step: "ItemRowStore.write", during: "Write" })
      )
    )

    const versions: ItemRowStoreShape["versions"] = dual(
      2,
      Effect.fnUntraced(
        function* (
          self: ReadonlyArray<ItemInstance>,
          organizationId: string
        ): Effect.fn.Return<HashMap.HashMap<ItemInstance, ItemRow["version"]>, LookupError> {
          const pieces = yield* jsonPieces(A.dedupe(self), { of: ItemInstance, most: mostAsked })
          const found = yield* Effect.forEach(
            pieces,
            (asked) => findVersions(VersionsAsked.make({ organizationId, items: asked })),
            { concurrency: 1 }
          )
          return HashMap.fromIterable(A.map(A.flatten(found), (row) => [row.item, row.version] as const))
        },
        storageRefused({ step: "ItemRowStore.versions", during: "Read" })
      )
    )

    return ItemRowStore.of({ write, versions })
  })
).pipe(Layer.provide(Drizzle.layer))
