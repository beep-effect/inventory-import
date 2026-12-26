/**
 * The two listings of imports, open and past, and the lists the store's own confirm carries: a part of
 * `ImportStore.adapter.ts`. The one thing not to break: an import whose confirm is still being written is listed as
 * such, never as one that is done.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, inArray, isNotNull, isNull, ne, not, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { Pending } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import type { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importSuggestion } from "../ImportSuggestion.table.ts"
import { importWriteList } from "../ImportWriteList.table.ts"
import { item } from "../Item.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { ItemsGuard, ListName, Scope, listCodecs } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import type { Selects } from "./modelAlone.ts"
import { lastConfirmFirst, lastPressOfModel } from "./modelAlone.ts"
import { storageRefused } from "./storage.ts"
import { wholeSuggestionWhere } from "./suggestionRows.ts"

// A confirm of an import, looked at for counts of it or of its take-back that are not written yet.
const uncounted = alias(importBatchRow, "uncounted")

// One of a write's lists, as a FROM clause and its condition: `j.value` is one value of it, `importWriteList` the
// piece it is in.
const listSource = sql`${importWriteList}, json_each(${importWriteList.piece}) AS j`
const listed = (input: { readonly org: string; readonly write: string; readonly list: ListName }): SQL | undefined =>
  and(
    eq(importWriteList.organizationId, input.org),
    eq(importWriteList.writeId, input.write),
    eq(importWriteList.list, input.list)
  )
// The values of one of a write's lists, for an `IN`.
const listValues = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly write: string
  readonly list: ListName
}) =>
  input.db
    .select({ value: sql`j.value` })
    .from(listSource)
    .where(listed(input))
// A value of a write's list exists for which `where` holds.
const anyListed = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly write: string
  readonly list: ListName
  readonly where?: SQL
}): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(listSource)
      .where(and(listed(input), input.where))
  )

/**
 * The guard of a write: its marker and the counts of what its judgement read.
 *
 * @category constructors
 */
export const guardOf = ({ write, read }: { readonly write: string; readonly read: ItemsAsRead }): ItemsGuard =>
  ItemsGuard.make({
    write,
    asked: read.asked,
    found: read.items.length,
    createdCount: read.created.length,
    suggestionCount: read.suggestions.length
  })

/**
 * What the judgement read of import `id` is still so: the organization's items under those keys exactly the ones
 * read, each still at the revision read (one edited, replaced, created or taken back since makes this false); the
 * import's created rows exactly those read (a take-back marks them); its suggestions exactly those read (a request
 * for suggestions stores more, and storing one moves no revision). A count and a check of each, so nothing is
 * missed.
 *
 * @category predicates
 */
export const itemsAsRead = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly guard: ItemsGuard.Encoded
}): SQL | undefined => {
  const { db, org, id, guard } = input
  if (guard.asked === 0) return sql`1=1`
  const write = guard.write
  // Every value of the list is there: none of it for which `there` is false.
  const eachThere = (each: { readonly list: ListName; readonly there: SQL }): SQL =>
    not(anyListed({ db, org, write, list: each.list, where: not(each.there) }))
  const count = sql`COUNT(*)`
  const items = sql`${db
    .select({ n: count })
    .from(item)
    .where(
      and(eq(item.organizationId, org), inArray(item.skuKey, listValues({ db, org, write, list: "Keys" })))
    )} = ${guard.found}`
  const created = sql`${db
    .select({ n: count })
    .from(importOutcome)
    .where(
      and(
        eq(importOutcome.organizationId, org),
        eq(importOutcome.importId, id),
        eq(importOutcome.outcome, sql`'Created'`)
      )
    )} = ${guard.createdCount}`
  // Only the rows that read as a whole suggestion (`wholeSuggestionWhere`), the rows the judgement can have read: a
  // stored row that is never shown is never counted, or the import would read as busy for good.
  const suggestions = sql`${db
    .select({ n: count })
    .from(importSuggestion)
    .where(
      and(eq(importSuggestion.organizationId, org), eq(importSuggestion.importId, id), wholeSuggestionWhere)
    )} = ${guard.suggestionCount}`
  return and(
    items,
    eachThere({
      list: "Items",
      there: exists(
        db
          .select({ one: sql`1` })
          .from(item)
          .where(
            and(
              eq(item.organizationId, importWriteList.organizationId),
              eq(item.id, sql`json_extract(j.value, '$.id')`),
              eq(item.revision, sql`json_extract(j.value, '$.revision')`)
            )
          )
      )
    }),
    created,
    eachThere({
      list: "Created",
      there: exists(
        db
          .select({ one: sql`1` })
          .from(importOutcome)
          .where(
            and(
              eq(importOutcome.organizationId, importWriteList.organizationId),
              eq(importOutcome.importId, importWriteList.importId),
              eq(importOutcome.outcome, sql`'Created'`),
              eq(importOutcome.rowNumber, sql`json_extract(j.value, '$.rowNumber')`),
              eq(importOutcome.part, sql`json_extract(j.value, '$.part')`)
            )
          )
      )
    }),
    suggestions,
    eachThere({
      list: "Suggestions",
      there: exists(
        db
          .select({ one: sql`1` })
          .from(importSuggestion)
          .where(
            and(
              eq(importSuggestion.organizationId, importWriteList.organizationId),
              eq(importSuggestion.importId, importWriteList.importId),
              eq(importSuggestion.id, sql`j.value`)
            )
          )
      )
    })
  )
}

type ListPiece<Name extends ListName> = (typeof listCodecs)[Name]["Type"]
/** One piece of one of a write's lists, put for the import whatever its revision. */
type ListPut<Name extends ListName> = (request: {
  readonly org: OrganizationId
  readonly id: string
  readonly write: string
  readonly seq: number
  readonly piece: ListPiece<Name>
}) => Pending<readonly []>

/**
 * What `listsOf` gives: the members that finish a reopen and list, and what the match and the confirm share of it.
 *
 * @category models
 */
export interface ImportLists extends Pick<ImportStoreShape, "finishReopen" | "listOpen" | "listPast"> {
  readonly dropLists: (request: { readonly org: OrganizationId; readonly write: string }) => Pending<readonly []>
  readonly putRead: (input: {
    readonly org: OrganizationId
    readonly id: string
    readonly write: string
    readonly read: ItemsAsRead
  }) => Effect.Effect<ReadonlyArray<Pending<readonly []>>, S.SchemaError>
  readonly openRevision: (request: Scope) => Pending<ReadonlyArray<{ readonly revision: number }>>
}

/**
 * The write lists and their guard, and the members that finish a reopen and list, their statements resolved once.
 *
 * @category constructors
 */
export const listsOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findOpen" | "countOpen">
): Effect.fn.Return<ImportLists, never, Drizzle> {
  const { query, batch, ItemRead, CreatedRead, textPieces, itemReadPieces, createdReadPieces, findOpen, countOpen } =
    deps

  // -- The lists a write carries --------------------------------------------------------------------------------
  //
  // D1 binds at most 100 values to a statement and holds at most 2 MB in one, and a file may have 50,000 rows
  // (`maxStagedRows`), so no statement binds a value per piece of a list. The lists a confirm carries, what its
  // judgement read, are put into `importWriteList` first, a piece to a statement; the statement that needs a whole list
  // reads it back (3 values bound, however long it is); the last statement deletes them. It is one batch, so nobody
  // sees them and a batch that fails leaves none.
  //
  // What its statements bind, for a file of any length:
  //
  //   a piece put (putListOf)       6 = write, list, seq, piece, org, import
  //   the guard (itemsAsRead)      20 = items under the keys 5 (org, keys 3, found), each item read 3, created rows
  //                                     counted 3 and each 3, suggestions counted 3 and each 3
  //   insertBatch                  32 = 9 of the confirm's row, org, import, revision, the guard 20
  //
  // Every other statement of the batch binds fewer, its rows as one JSON value. What grows with the file is how many
  // statements a batch has, never what one binds: 32 at most, at 50,000 rows as at one. At 50,000 rows a list is put in
  // 10 statements; texts long enough to pass `pieceBytes` a piece make more of them.
  const putListOf = Effect.fnUntraced(function* <Name extends ListName>(
    list: Name
  ): Effect.fn.Return<ListPut<Name>, never, Drizzle> {
    const codec: S.Codec<ListPiece<ListName>, string> = listCodecs[list]
    const put = yield* Drizzle.statement({
      Request: S.Struct({
        org: OrganizationId,
        id: S.String,
        write: S.String,
        list: ListName,
        seq: S.Int,
        piece: codec
      }),
      Result: NoRows,
      build: ({ request: r, db }) =>
        db.insert(importWriteList).select(
          db
            .select({
              organizationId: importDraft.organizationId,
              importId: importDraft.id,
              writeId: sql`${r.write}`.as("writeId"),
              list: sql`${r.list}`.as("list"),
              seq: sql`${r.seq}`.as("seq"),
              piece: sql`${r.piece}`.as("piece")
            })
            .from(importDraft)
            .where(and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id)))
        )
    })
    return (request) => put({ ...request, list })
  })
  const putKeys = yield* putListOf(ListName.Enum.Keys)
  const putItems = yield* putListOf(ListName.Enum.Items)
  const putCreated = yield* putListOf(ListName.Enum.Created)
  const putSuggestions = yield* putListOf(ListName.Enum.Suggestions)
  const dropLists = yield* Drizzle.statement({
    Request: S.Struct({ org: OrganizationId, write: S.String }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .delete(importWriteList)
        .where(and(eq(importWriteList.organizationId, r.org), eq(importWriteList.writeId, r.write)))
  })
  // The statements that put what a judgement read where the guard reads it, at whatever revision the draft is.
  const putRead: ImportLists["putRead"] = Effect.fnUntraced(function* ({
    read,
    ...scope
  }: {
    readonly org: OrganizationId
    readonly id: string
    readonly write: string
    readonly read: ItemsAsRead
  }): Effect.fn.Return<ReadonlyArray<Pending<readonly []>>, S.SchemaError> {
    if (ItemsAsRead.guards.Skipped(read)) return []
    // What a judgement read is put whatever the draft's revision: the guard that reads it is what holds the write.
    const keys = yield* textPieces(read.keys)
    const items = yield* itemReadPieces(A.map(read.items, (item) => ItemRead.make(item)))
    const created = yield* createdReadPieces(A.map(read.created, (row) => CreatedRead.make(row)))
    const suggestions = yield* textPieces(read.suggestions)
    return [
      ...A.map(keys, (piece, seq) => putKeys({ ...scope, seq, piece })),
      ...A.map(items, (piece, seq) => putItems({ ...scope, seq, piece })),
      ...A.map(created, (piece, seq) => putCreated({ ...scope, seq, piece })),
      ...A.map(suggestions, (piece, seq) => putSuggestions({ ...scope, seq, piece }))
    ]
  })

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

  // A closed import whose open standing `DraftRows` has recorded, at the revision read: the repair cannot get ahead of
  // that projection, nor open a later confirm.
  const reopenDraft = yield* Drizzle.statement({
    Request: S.Struct({ scope: Scope, revision: S.Int }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({ status: sql`'Open'`, revision: sql`${importDraft.revision} + 1` })
        .where(
          and(
            eq(importDraft.organizationId, r.scope.org),
            eq(importDraft.id, r.scope.id),
            sql`${importDraft.status} IN ('Imported', 'TakenBack')`,
            eq(importDraft.draftStanding, sql`'Open'`),
            eq(importDraft.revision, r.revision)
          )
        )
  })

  const finishReopen: ImportStoreShape["finishReopen"] = dual(
    2,
    Effect.fn("Imports.finishReopen")(
      function* (draft: Draft, organizationId: OrganizationId): Effect.fn.Return<void, D1Error> {
        const scope = Scope.make({ org: organizationId, id: draft.id })
        yield* batch([reopenDraft({ scope, revision: draft.revision })])
      },
      storageRefused({ step: "Imports.finishReopen", during: "Write" })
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

  return { dropLists, putRead, openRevision, finishReopen, listOpen, listPast }
})
