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

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import type { D1Query } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"

import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite, isOfOrganization, itemOfWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"
import type { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "./internal/identity.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

type LookupError = S.SchemaError | SqlError.SqlError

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
export const ItemRowStoreD1: Layer.Layer<ItemRowStore, never, SqlClient.SqlClient | D1> = Layer.effect(
  ItemRowStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const { batch } = yield* D1

    const findVersions = SqlSchema.findAll({
      Request: VersionsAsked,
      Result: VersionRow,
      execute: ({ organizationId, items }) => sql`SELECT item, version FROM itemRow
        WHERE organizationId = ${organizationId} AND item IN (SELECT value FROM json_each(${items}))`
    })

    const statementsOf: {
      (organizationId: string): (write: ItemRowWrite) => ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>>
    } = dual(
      2,
      (write: ItemRowWrite, organizationId: string): ReadonlyArray<Effect.Effect<D1Query<NoRows>, D1Error>> => {
        const place: WritePlace = write.place
        const item = itemOfWrite(write)
        const pending = (query: Statement.Statement<unknown>) =>
          D1.statement({ Request: S.Void, Result: NoRows, execute: () => query })(undefined)
        const fresh = sql`NOT EXISTS (SELECT 1 FROM projectionMarker WHERE organizationId = ${organizationId}
        AND projection = ${projection} AND stream = ${place.stream} AND seq = ${place.seq})`
        const record = D1.statement({
          Request: S.Struct({ fields: ItemRow.fields.fields, version: ItemRow.fields.version }),
          Result: NoRows,
          execute: ({ fields, version }) => sql`UPDATE itemRow SET fields = ${fields}, version = ${version}
          WHERE organizationId = ${organizationId} AND item = ${item} AND ${fresh}`
        })
        const made = ItemRowWrite.match(write, {
          Created: ({ row }) => [
            D1.statement({
              Request: ItemRow,
              Result: NoRows,
              execute: (row) => sql`INSERT INTO itemRow
            (organizationId, item, createdBy, importId, confirm, sourceRow, sourcePart, fields, version)
            SELECT ${organizationId}, ${row.item}, ${row.createdBy}, ${row.importId}, ${row.confirm}, ${row.row},
              ${row.part}, ${row.fields}, ${row.version}
            WHERE ${fresh}
            ON CONFLICT (organizationId, item) DO UPDATE SET
              createdBy = excluded.createdBy, importId = excluded.importId, confirm = excluded.confirm,
              sourceRow = excluded.sourceRow, sourcePart = excluded.sourcePart, fields = excluded.fields,
              version = excluded.version`
            })(row)
          ],
          Replaced: ({ copy, fields, version }) => [
            record({ fields, version }),
            D1.statement({
              Request: S.Struct({ ...ReplacedCopy.fields, restored: S.BooleanFromBit }),
              Result: NoRows,
              execute: (copy) => sql`INSERT INTO itemRowCopy
              (organizationId, item, stream, seq, importId, confirm, replacedById, fields, version, replacedBy, restored)
              SELECT ${organizationId}, ${item}, ${place.stream}, ${place.seq}, ${copy.importId}, ${copy.confirm},
                ${copy.by}, ${copy.fields}, ${copy.version}, ${copy.replacedBy}, ${copy.restored}
              WHERE ${fresh}
              ON CONFLICT (organizationId, item, stream, seq) DO NOTHING`
            })(copy)
          ],
          // The copy is marked against the version the row is on before the restore, so it goes first.
          Restored: ({ importId, fields, version }) => [
            pending(sql`UPDATE itemRowCopy SET restored = 1
            WHERE organizationId = ${organizationId} AND item = ${item} AND importId = ${importId} AND restored = 0
              AND replacedBy = (SELECT version FROM itemRow WHERE organizationId = ${organizationId} AND item = ${item})
              AND ${fresh}`),
            record({ fields, version })
          ],
          Removed: () => [
            pending(sql`DELETE FROM itemRow WHERE organizationId = ${organizationId} AND item = ${item} AND ${fresh}`)
          ]
        })
        return [
          ...made,
          pending(sql`INSERT INTO projectionMarker (organizationId, projection, stream, seq, importId)
          VALUES (${organizationId}, ${projection}, ${place.stream}, ${place.seq}, ${item})
          ON CONFLICT (organizationId, projection, stream, seq) DO NOTHING`)
        ]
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
)
