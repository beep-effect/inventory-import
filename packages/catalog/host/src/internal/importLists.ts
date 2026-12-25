/**
 * The revision an open import is at, reopening a closed one, and the two listings of imports: a part of
 * `ImportStore.adapter.ts`. The one thing not to break: only a closed import is reopened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, desc, eq, exists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { Pending } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import type { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import type { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatch } from "../ImportBatch.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { item } from "../Item.table.ts"
import { actingOperatorName, activityColumns } from "./auditLine.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { Scope } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { Acting } from "./importRows.ts"
import { storageRefused } from "./storage.ts"

/**
 * What `listsOf` gives: the members that reopen and list, and the revision the confirm answers with.
 *
 * @category models
 */
export interface ImportLists extends Pick<ImportStoreShape, "reopen" | "listOpen" | "listPast"> {
  readonly openRevision: (request: Scope) => Pending<ReadonlyArray<{ readonly revision: number }>>
}

/**
 * The members that reopen and list, and the read of an open import's revision, their statements resolved once.
 *
 * @category constructors
 */
export const listsOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findOpen" | "countOpen">
): Effect.fn.Return<ImportLists, never, Drizzle> {
  const { query, batch, random, now, ReopenRequest, findOpen, countOpen } = deps

  const openRevision = yield* Drizzle.statement({
    Request: Scope,
    Result: S.Array(S.Struct({ revision: S.Int })),
    build: ({ request: r, db }) =>
      db
        .select({ revision: importDraft.revision })
        .from(importDraft)
        .where(
          and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id), eq(importDraft.status, sql`'Open'`))
        )
  })

  // The import is closed: confirmed, or every confirm taken back.
  const closed = (input: {
    readonly db: DrizzleBuilders
    readonly org: string
    readonly id: string
  }): SQL | undefined =>
    and(
      eq(importDraft.organizationId, input.org),
      eq(importDraft.id, input.id),
      sql`${importDraft.status} IN ('Imported', 'TakenBack')`
    )
  const reopenedLine = yield* Drizzle.statement({
    Request: ReopenRequest,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(activity).select(
        db
          .select(
            activityColumns(r, {
              action: sql`'Reopened'`.as("action"),
              detail: sql`''`.as("detail"),
              fact: sql`${r.fact}`.as("fact")
            })
          )
          .from(sql`(SELECT 1)`)
          .where(
            exists(
              db
                .select({ one: sql`1` })
                .from(importDraft)
                .where(closed({ db, org: r.org, id: r.id }))
            )
          )
      )
  })
  const reopenDraft = yield* Drizzle.statement({
    Request: S.Struct({ scope: Scope, audit: S.Boolean, revision: S.Int }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({ status: sql`'Open'`, revision: sql`${importDraft.revision} + 1` })
        .where(
          and(
            closed({ db, org: r.scope.org, id: r.scope.id }),
            // A repair cannot get ahead of DraftRows or open a later confirm.
            r.audit ? undefined : and(eq(importDraft.draftStanding, sql`'Open'`), eq(importDraft.revision, r.revision))
          )
        )
  })

  const reopen: ImportStoreShape["reopen"] = dual(
    3,
    Effect.fn("Imports.reopen")(
      function* (draft: Draft, actor: Member, options: { readonly audit: boolean }): Effect.fn.Return<void, D1Error> {
        const at = yield* now
        const operator = yield* actingOperatorName
        const activity = yield* random.uuidV4()
        const line = reopenedLine(
          ReopenRequest.make(
            Struct.assign(Acting.ofMember(actor), {
              id: draft.id,
              activity,
              at,
              fact: (DraftStatus.is.TakenBack(draft.status)
                ? ActivityFact.cases.ReopenedAfterTakeBack
                : ActivityFact.cases.ReopenedForRows
              ).make({ fileName: draft.fileName }),
              operator
            })
          )
        )
        const open = reopenDraft({
          scope: Scope.make({ org: actor.organizationId, id: draft.id }),
          revision: draft.revision,
          audit: options.audit
        })
        yield* batch(options.audit ? [line, open] : [open])
      },
      storageRefused({ step: "Imports.reopen", during: "Write" })
    )
  )

  const listOpen = Effect.fn("Imports.listOpen")(
    function* ({
      organizationId,
      limit
    }: ImportListQuery): Effect.fn.Return<
      { readonly drafts: ReadonlyArray<Draft>; readonly total: number },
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
  const countPast = SqlSchema.findOne({
    Request: OrganizationId,
    Result: S.Struct({ n: S.Int }),
    execute: (org) =>
      query((db) =>
        db
          .select({ n: sql`COUNT(DISTINCT ${importBatch.importId})` })
          .from(importBatch)
          .where(eq(importBatch.organizationId, org))
      )
  })
  // The last confirm of each import: the one confirmed last, the later written of two at the same moment.
  const last = alias(importBatch, "x")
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
            status: importDraft.status,
            confirmedByName: importBatch.confirmedByName,
            confirmedAt: importBatch.confirmedAt,
            notImported: importBatch.notImported,
            items: sql`${db
              .select({ n: sql`COUNT(*)` })
              .from(item)
              .where(and(eq(item.organizationId, importDraft.organizationId), eq(item.importId, importDraft.id)))}`.as(
              "items"
            )
          })
          .from(importDraft)
          .innerJoin(
            importBatch,
            and(eq(importBatch.organizationId, importDraft.organizationId), eq(importBatch.importId, importDraft.id))
          )
          .where(
            and(
              eq(importDraft.organizationId, organizationId),
              sql`${importBatch}.rowid = ${db
                .select({ at: sql`${last}.rowid` })
                .from(last)
                .where(and(eq(last.organizationId, importDraft.organizationId), eq(last.importId, importDraft.id)))
                .orderBy(desc(last.confirmedAt), sql`${last}.rowid DESC`)
                .limit(1)}`
            )
          )
          .orderBy(desc(importBatch.confirmedAt), sql`${importBatch}.rowid DESC`)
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

  return { openRevision, reopen, listOpen, listPast }
})
