/**
 * The ItemRows projection on D1. One call writes one organization's writes, of one item or several, as one atomic
 * batch, each write's statements
 * conditional on the absence of its event's marker and the marker inserted after them, so a write handed twice,
 * whole or in part, writes once (decision 18). It writes `itemRow` and `itemRowCopy`, its own tables, never today's
 * `item` or `importReplaced`, until move 4 (decision of 2026-11-29, "Own tables until move 4"). Every statement names
 * the organization the call is for first: `ItemRows` is keyed by it (decision of 2026-12-03, "ItemRows is keyed by the
 * organization").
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
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, notExists, sql } from "drizzle-orm"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite, isOfOrganization, itemOfWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { projectionMarker } from "./ProjectionMarker.table.ts"
import { $I } from "./internal/identity.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { drizzleReads } from "./internal/reads.ts"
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
 * @since 0.0.0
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
      notExists(
        db
          .select({ one: sql`1` })
          .from(projectionMarker)
          .where(
            and(
              eq(projectionMarker.organizationId, at.organizationId),
              eq(projectionMarker.projection, projection),
              eq(projectionMarker.stream, at.place.stream),
              eq(projectionMarker.seq, at.place.seq)
            )
          )
      )

    const record = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, fields: ItemRow.fields.fields, version: ItemRow.fields.version }),
      Result: NoRows,
      build: ({ request: { at, fields, version }, db }) =>
        db
          .update(itemRow)
          .set({ fields, version })
          .where(and(item(at), fresh({ db, at })))
    })
    const create = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, row: ItemRow }),
      Result: NoRows,
      build: ({ request: { at, row }, db }) =>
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
                version: sql`${row.version}`.as("version")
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
              version: sql`excluded.version`
            }
          })
    })
    const keepCopy = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, copy: S.Struct({ ...ReplacedCopy.fields, restored: S.BooleanFromBit }) }),
      Result: NoRows,
      build: ({ request: { at, copy }, db }) =>
        db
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
                restored: sql`${copy.restored}`.as("restored")
              })
              .from(sql`(SELECT 1)`)
              .where(fresh({ db, at }))
          )
          .onConflictDoNothing({
            target: [itemRowCopy.organizationId, itemRowCopy.item, itemRowCopy.stream, itemRowCopy.seq]
          })
    })
    // The copy is marked against the version the row is on before the restore.
    const markRestored = yield* Drizzle.statement({
      Request: S.Struct({ at: WriteAt, importId: ItemRow.fields.importId }),
      Result: NoRows,
      build: ({ request: { at, importId }, db }) =>
        db
          .update(itemRowCopy)
          .set({ restored: 1 })
          .where(
            and(
              eq(itemRowCopy.organizationId, at.organizationId),
              eq(itemRowCopy.item, at.item),
              eq(itemRowCopy.importId, importId),
              eq(itemRowCopy.restored, 0),
              eq(
                itemRowCopy.replacedBy,
                sql`(${db.select({ version: itemRow.version }).from(itemRow).where(item(at))})`
              ),
              fresh({ db, at })
            )
          )
    })
    const remove = yield* Drizzle.statement({
      Request: WriteAt,
      Result: NoRows,
      build: ({ request: at, db }) => db.delete(itemRow).where(and(item(at), fresh({ db, at })))
    })
    const mark = yield* Drizzle.statement({
      Request: WriteAt,
      Result: NoRows,
      build: ({ request: at, db }) =>
        db
          .insert(projectionMarker)
          .values({
            organizationId: at.organizationId,
            projection,
            stream: at.place.stream,
            seq: at.place.seq,
            importId: at.item
          })
          .onConflictDoNothing({
            target: [
              projectionMarker.organizationId,
              projectionMarker.projection,
              projectionMarker.stream,
              projectionMarker.seq
            ]
          })
    })

    const statementsOf: {
      (organizationId: string): (write: ItemRowWrite) => ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
    } = dual(
      2,
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> => {
        const at = WriteAt.make({ organizationId, place: write.place, item: itemOfWrite(write) })
        const made = ItemRowWrite.match(write, {
          Created: ({ row }) => [create({ at, row })],
          Replaced: ({ copy, fields, version }) => [record({ at, fields, version }), keepCopy({ at, copy })],
          // The copy is marked against the version the row is on before the restore, so it goes first.
          Restored: ({ importId, fields, version }) => [
            markRestored({ at, importId }),
            record({ at, fields, version })
          ],
          Removed: () => [remove(at)]
        })
        return [...made, mark(at)]
      }
    )

    const write: ItemRowStoreShape["write"] = dual(
      2,
      Effect.fn("ItemRowStore.write")(
        function* (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.fn.Return<void, D1Error> {
          const stray = A.findFirst(self, (w) => !isOfOrganization(w, organizationId))
          if (O.isSome(stray))
            return yield* Effect.die(
              Invariant.make({ message: `ItemRows handed ${itemOfWrite(stray.value)} under ${organizationId}` })
            )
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
