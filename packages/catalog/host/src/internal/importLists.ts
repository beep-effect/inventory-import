/**
 * The two listings of imports, open and past: a part of `ImportStore.adapter.ts`. The one thing not to break: an
 * import whose confirm is still being written is listed as such, never as one that is done.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, isNotNull, isNull, ne, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { D1Error } from "@beep/d1/D1Error"

import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import type { OpenDraft } from "@inventory/catalog-domain/Import/values/OpenDraft.value"
import type { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import type { Selects } from "./modelAlone.ts"
import { lastConfirmFirst, lastPressOfModel } from "./modelAlone.ts"
import { storageRefused } from "./storage.ts"

// A confirm of an import, looked at for counts of it or of its take-back that are not written yet.
const uncounted = alias(importBatchRow, "uncounted")

/**
 * What `listsOf` gives: the members of `ImportStore` that list imports.
 *
 * @category models
 */
export type ImportLists = Pick<ImportStoreShape, "listOpen" | "listPast">

/**
 * Build the members that list the open and the past imports.
 *
 * @category constructors
 */
export const listsOf = ({
  query,
  findOpen,
  countOpen
}: Pick<ImportStoreKit, "query"> & Pick<ImportReads, "findOpen" | "countOpen">): ImportLists => {
  const listOpen = Effect.fn("Imports.listOpen")(
    function* ({
      organizationId,
      limit
    }: ImportListQuery): Effect.fn.Return<
      { readonly drafts: ReadonlyArray<OpenDraft>; readonly total: number },
      S.SchemaError | SqlError.SqlError | D1Error | Cause.NoSuchElementError
    > {
      const drafts = yield* findOpen({ org: organizationId, limit })
      const total = yield* countOpen(organizationId)
      return { drafts, total: total.n }
    },
    storageRefused({ step: "Imports.listOpen", during: "Read" })
  )

  const readPastImports = S.decodeUnknownEffect(
    S.Array(
      S.Opaque<PastImport>()(PastImport.annotateKey({ description: "One confirmed import read from the database" }))
    )
  )
  // Each draft of the organization staged through the model, beside its last confirm whose counts are written.
  const confirmedIn = ({ db, org }: { readonly db: Selects; readonly org: string }) =>
    and(
      eq(importDraft.organizationId, org),
      isNotNull(importDraft.draftUploadJson),
      ne(importDraft.draftStanding, "Removed"),
      lastPressOfModel(db)
    )
  const itsPress = and(
    eq(importBatchRow.organizationId, importDraft.organizationId),
    eq(importBatchRow.importId, importDraft.id)
  )
  // A press of the import whose counts are not stored yet, of the side `unfinished` names.
  const underWay = (input: { readonly db: Selects; readonly unfinished: SQL | undefined }) =>
    exists(
      input.db
        .select({ one: sql`1` })
        .from(uncounted)
        .where(
          and(
            eq(uncounted.organizationId, importDraft.organizationId),
            eq(uncounted.importId, importDraft.id),
            input.unfinished
          )
        )
    )
  const beingWritten = isNull(uncounted.notImported)
  const beingTakenBack = and(isNotNull(uncounted.takeBackId), isNull(uncounted.removed))
  // Until a press has done its last item the import reads as it stood before it: open before a confirm, and imported
  // before a take-back, since taking back an import that is open leaves it open.
  const standingShown = (db: Selects) => sql`CASE
    WHEN ${importDraft.draftStanding} = 'Imported' AND ${underWay({ db, unfinished: beingWritten })} THEN 'Open'
    WHEN ${importDraft.draftStanding} = 'TakenBack' AND ${underWay({ db, unfinished: beingTakenBack })} THEN 'Imported'
    ELSE ${importDraft.draftStanding} END`
  const countPast = SqlSchema.findOne({
    Request: OrganizationId,
    Result: S.Struct({ n: S.Int }),
    execute: (org) =>
      query((db) =>
        db
          .select({ n: sql`COUNT(*)` })
          .from(importDraft)
          .innerJoin(importBatchRow, itsPress)
          .where(confirmedIn({ db, org }))
      )
  })
  const listPast = Effect.fn("Imports.listPast")(
    function* ({
      organizationId,
      limit
    }: PastImportListQuery): Effect.fn.Return<
      { readonly imports: ReadonlyArray<PastImport>; readonly total: number },
      StorageUnavailable | S.SchemaError | SqlError.SqlError | D1Error | Cause.NoSuchElementError
    > {
      // Read the last confirmation and count items from what is stored now, including after a take-back or edit.
      const rows = yield* query((db) => {
        const all = db
          .select({
            id: importDraft.id,
            fileName: importDraft.fileName,
            rowCount: importDraft.rowCount,
            status: standingShown(db).as("status"),
            confirmedByName: importBatchRow.confirmedByName,
            confirmedAt: importBatchRow.confirmedAt,
            notImported: importBatchRow.notImported,
            items: sql`${db
              .select({ n: sql`COUNT(*)` })
              .from(itemRow)
              .where(
                and(eq(itemRow.organizationId, importDraft.organizationId), eq(itemRow.importId, importDraft.id))
              )}`.as("items")
          })
          .from(importDraft)
          .innerJoin(importBatchRow, itsPress)
          .where(confirmedIn({ db, org: organizationId }))
          .orderBy(...lastConfirmFirst(importBatchRow))
        return O.match(limit, { onNone: () => all, onSome: (most) => all.limit(most) })
      })
      const imports = yield* readPastImports(rows).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.logWarning("A stored confirmation failed its schema").pipe(
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
          )
        )
      )
      if (O.isNone(limit)) return { imports, total: imports.length }
      const total = yield* countPast(organizationId)
      return { imports, total: total.n }
    },
    storageRefused({ step: "Imports.listPast", during: "Read" })
  )

  return { listOpen, listPast }
}
