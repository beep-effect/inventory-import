/**
 * The lists a save, a match and a confirm carry, the guard that holds each to what its judgement read, the save
 * itself, reopening and the two listings: a part of `ImportStore.adapter.ts`. The one thing not to break: every
 * statement of a save checks the same condition, in one batch.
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
import { and, desc, eq, exists, inArray, not, notExists, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { Pending } from "@beep/d1/D1"
import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ComparedAt } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Decided } from "@inventory/catalog-domain/Import/values/Decided.value"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import type { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import type { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatch } from "../ImportBatch.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importSuggestion } from "../ImportSuggestion.table.ts"
import { importWriteList } from "../ImportWriteList.table.ts"
import { item } from "../Item.table.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { ItemsGuard, ListName, Scope, listCodecs } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { Acting } from "./importRows.ts"
import { storageRefused } from "./storage.ts"
import { wholeSuggestionWhere } from "./suggestionRows.ts"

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

// A decision differs from what is stored when the row has none yet, or a different one.
const differs = (input: { readonly db: DrizzleBuilders; readonly org: string; readonly write: string }): SQL =>
  anyListed({
    ...input,
    list: "Sets",
    where: notExists(
      input.db
        .select({ one: sql`1` })
        .from(importDecision)
        .where(
          and(
            eq(importDecision.organizationId, importWriteList.organizationId),
            eq(importDecision.importId, importWriteList.importId),
            eq(importDecision.rowId, sql`json_extract(j.value, '$.rowId')`),
            eq(importDecision.decisionJson, sql`json_extract(j.value, '$.json')`)
          )
        )
    )
  })
const clears = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly write: string
}): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(importDecision)
      .where(
        and(
          eq(importDecision.organizationId, input.org),
          eq(importDecision.importId, input.id),
          inArray(importDecision.rowId, listValues({ ...input, list: "Clears" }))
        )
      )
  )

/** The guard of a write: its marker and the counts of what its judgement read. */
export const guardOf: {
  (read: ItemsAsRead): (write: string) => ItemsGuard
  (write: string, read: ItemsAsRead): ItemsGuard
} = dual(2, (write: string, read: ItemsAsRead): ItemsGuard =>
  ItemsGuard.make({
    write,
    asked: read.asked,
    found: read.items.length,
    createdCount: read.created.length,
    suggestionCount: read.suggestions.length
  })
)

/**
 * What the judgement read of import `id` is still so: the organization's items under those keys exactly the ones
 * read, each still at the revision read (one edited, replaced, created or taken back since makes this false); the
 * import's created rows exactly those read (a take-back marks them); its suggestions exactly those read (a request
 * for suggestions stores more, and storing one moves no revision). A count and a check of each, so nothing is
 * missed.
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

// The draft is open, its column choices are still those the save's decisions were judged against, and the stored
// items that judgement read are as read: a match or an item change since writes nothing of the save. Part of every
// statement that writes it, so neither falls in between.
const sameChoices = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly choices: string
  readonly guard: ItemsGuard.Encoded
}): SQL | undefined =>
  and(
    exists(
      input.db
        .select({ one: sql`1` })
        .from(importDraft)
        .where(
          and(
            eq(importDraft.organizationId, input.org),
            eq(importDraft.id, input.id),
            eq(importDraft.status, sql`'Open'`),
            eq(importDraft.choicesJson, input.choices)
          )
        )
    ),
    itemsAsRead(input)
  )

type ListPiece<Name extends ListName> = (typeof listCodecs)[Name]["Type"]
/** One piece of one of a write's lists, put at a revision and a count of saves (none holds at any). */
type ListPut<Name extends ListName> = (request: {
  readonly org: OrganizationId
  readonly id: string
  readonly write: string
  readonly seq: number
  readonly piece: ListPiece<Name>
  readonly expected: O.Option<number>
  readonly expectedSaves: O.Option<number>
}) => Pending<readonly []>

/** What `listsOf` gives: the members that save, reopen and list, and what the match and the confirm share of it. */
export interface ImportLists extends Pick<ImportStoreShape, "decide" | "reopen" | "listOpen" | "listPast"> {
  readonly dropLists: (request: { readonly org: OrganizationId; readonly write: string }) => Pending<readonly []>
  readonly putRead: {
    (
      read: ItemsAsRead
    ): (scope: {
      readonly org: OrganizationId
      readonly id: string
      readonly write: string
    }) => Effect.Effect<ReadonlyArray<Pending<readonly []>>, S.SchemaError>
    (
      scope: { readonly org: OrganizationId; readonly id: string; readonly write: string },
      read: ItemsAsRead
    ): Effect.Effect<ReadonlyArray<Pending<readonly []>>, S.SchemaError>
  }
  readonly openRevision: (
    request: Scope
  ) => Pending<ReadonlyArray<{ readonly revision: number; readonly saves: number }>>
}

/** The write lists and their guard, and the members that save, reopen and list, their statements resolved once. */
export const listsOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findOpen" | "countOpen">
): Effect.fn.Return<ImportLists, never, Drizzle> {
  const {
    query,
    batch,
    run,
    random,
    now,
    ItemRead,
    CreatedRead,
    SaveWrite,
    ReopenRequest,
    textPieces,
    itemReadPieces,
    createdReadPieces,
    decisionPieces,
    findOpen,
    countOpen
  } = deps

  // -- The lists a write carries --------------------------------------------------------------------------------
  //
  // D1 binds at most 100 values to a statement and holds at most 2 MB in one, and a file may have 50,000 rows
  // (`maxStagedRows`), so no statement binds a value per piece of a list. The lists a save, a match and a confirm
  // carry are put into `importWriteList` first, a piece to a statement; the statements that need a whole list read
  // it back (3 values bound, however long it is); the last statement deletes them. It is one batch, so nobody sees
  // them and a batch that fails leaves none.
  //
  // What each statement of those three batches binds, for a file of any length:
  //
  //   a piece put (putPiece)        8 = write, list, seq, piece, org, import, the revision and the saves it is put
  //                                     at (each null when the piece holds at any)
  //   the guard (itemsAsRead)      20 = items under the keys 5 (org, keys 3, found), each item read 3, created rows
  //                                     counted 3 and each 3, suggestions counted 3 and each 3
  //   openChoices                  22 = the guard 20, org, import
  //   bumpRevision                 31 = org, import, choices, the guard 20, sets 3, clears 5 (org, import, 3)
  //   upsertDecisions              31 = import, org, actor, name, at, sets 3, sameChoices 23 (3 and the guard)
  //   clearDecisions               28 = org, import, clears 3, sameChoices 23
  //   matchedLine                  30 = 6 of the line, org, import, revision, choices, the guard 20
  //   insertBatch                  29 = 6 of the confirm's row, org, import, revision, the guard 20
  //   saveChoice 9, closeDraft 6, countBatch 10, importedLine 14, openRevision 2, dropLists 2
  //   one per piece: rewriteDecisions 6, saveAtConfirm 10, clearAtConfirm 5, insertItems 9, keepReplaced 7,
  //     replaceItems 8, insertOutcomes 13, insertChanges 9; a read of stored items by key (findStored) 2
  //
  // What grows with the file is how many statements a batch has, never what one binds: 31 at most, at 50,000 rows as
  // at one. At 50,000 rows a list is put in 25 statements (decisions set) or 10 (cleared, keys, items found, each
  // 50,000 created rows); texts long enough to pass `pieceBytes` a piece make more of them. Every other
  // statement here binds a fixed handful, its rows (if any) as one JSON value (a take-back's confirms, at most 10).
  //
  // A list given a revision is put only while the draft is at it, before anything in the batch moves it: at another
  // one there is nothing to write from, so nothing of the save is written.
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
        piece: codec,
        expected: S.OptionFromNullOr(S.Int),
        expectedSaves: S.OptionFromNullOr(S.Int)
      }),
      Result: NoRows,
      // A revision or a count of saves that is none holds at any: NULL leaves the column compared with itself.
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
            .where(
              and(
                eq(importDraft.organizationId, r.org),
                eq(importDraft.id, r.id),
                eq(importDraft.revision, sql`coalesce(${r.expected}, ${importDraft.revision})`),
                eq(importDraft.saves, sql`coalesce(${r.expectedSaves}, ${importDraft.saves})`)
              )
            )
        )
    })
    return (request) => put({ ...request, list })
  })
  const putSets = yield* putListOf(ListName.Enum.Sets)
  const putClears = yield* putListOf(ListName.Enum.Clears)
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
  const putRead: ImportLists["putRead"] = dual(
    2,
    Effect.fnUntraced(function* (
      scope: { readonly org: OrganizationId; readonly id: string; readonly write: string },
      read: ItemsAsRead
    ): Effect.fn.Return<ReadonlyArray<Pending<readonly []>>, S.SchemaError> {
      if (ItemsAsRead.guards.Skipped(read)) return []
      // What a judgement read is put whatever the draft's revision: the guard that reads it is what holds the save.
      const atAnyRevision = { expected: O.none<number>(), expectedSaves: O.none<number>() }
      const keys = yield* textPieces(read.keys)
      const items = yield* itemReadPieces(A.map(read.items, (item) => ItemRead.make(item)))
      const created = yield* createdReadPieces(A.map(read.created, (row) => CreatedRead.make(row)))
      const suggestions = yield* textPieces(read.suggestions)
      return [
        ...A.map(keys, (piece, seq) => putKeys({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(items, (piece, seq) => putItems({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(created, (piece, seq) => putCreated({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(suggestions, (piece, seq) => putSuggestions({ ...scope, seq, piece, ...atAnyRevision }))
      ]
    })
  )

  // Bumps the revision only when the save changes something, before the writes below make it true.
  const bumpRevision = yield* Drizzle.statement({
    Request: SaveWrite,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({ revision: sql`${importDraft.revision} + 1` })
        .where(
          and(
            eq(importDraft.organizationId, r.org),
            eq(importDraft.id, r.id),
            eq(importDraft.status, sql`'Open'`),
            eq(importDraft.choicesJson, r.choices),
            itemsAsRead({ db, org: r.org, id: r.id, guard: r }),
            or(differs({ db, org: r.org, write: r.write }), clears({ db, org: r.org, id: r.id, write: r.write }))
          )
        )
  })
  // The revision the draft is at, as a value inside a statement.
  const draftRevision = (input: {
    readonly db: DrizzleBuilders
    readonly org: SQL | string
    readonly id: SQL | string
  }) =>
    sql`${input.db
      .select({ revision: importDraft.revision })
      .from(importDraft)
      .where(and(eq(importDraft.organizationId, input.org), eq(importDraft.id, input.id)))}`
  // Every stored row the save names was last saved by its sender, on the revision the draft is at before the save
  // moves it, whether or not the save changes it: a person who sends exactly what is stored decided the row too.
  // Before the revision is moved, so it reads the revision the save was made on.
  const touchDecisions = yield* Drizzle.statement({
    Request: S.Struct({ ...SaveWrite.fields, ...Acting.fields }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDecision)
        .set({ lastSavedById: r.actor, lastSavedRevision: draftRevision({ db, org: r.org, id: r.id }) })
        .where(
          and(
            eq(importDecision.organizationId, r.org),
            eq(importDecision.importId, r.id),
            inArray(
              importDecision.rowId,
              db
                .select({ rowId: sql`json_extract(j.value, '$.rowId')` })
                .from(listSource)
                .where(listed({ org: r.org, write: r.write, list: "Sets" }))
            ),
            sameChoices({ db, org: r.org, id: r.id, choices: r.choices, guard: r })
          )
        )
  })
  // One more save has named a row of the draft: what a save whose rows waited checks it was compared at.
  const countSave = yield* Drizzle.statement({
    Request: SaveWrite,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({ saves: sql`${importDraft.saves} + 1` })
        .where(
          and(
            eq(importDraft.organizationId, r.org),
            eq(importDraft.id, r.id),
            eq(importDraft.status, sql`'Open'`),
            eq(importDraft.choicesJson, r.choices),
            itemsAsRead({ db, org: r.org, id: r.id, guard: r }),
            or(
              anyListed({ db, org: r.org, write: r.write, list: "Sets" }),
              anyListed({ db, org: r.org, write: r.write, list: "Clears" })
            )
          )
        )
  })
  const upsertDecisions = yield* Drizzle.statement({
    Request: S.Struct({ ...SaveWrite.fields, ...Acting.fields, at: D1Instant }),
    Result: NoRows,
    // The same decision sent again leaves the row (who made it, and the revision it was saved at) as it is. Saved at
    // the revision this save moved the draft to, the statement before; a row new or changed moved it by one, so the
    // revision it was made on is one less. The actor is bound once, as the source `a`.
    build: ({ request: r, db }) =>
      db
        .insert(importDecision)
        .select(
          db
            .select({
              importId: sql`${r.id}`.as("importId"),
              organizationId: sql`${r.org}`.as("organizationId"),
              rowId: sql`json_extract(j.value, '$.rowId')`.as("rowId"),
              decisionJson: sql`json_extract(j.value, '$.json')`.as("decisionJson"),
              decidedById: sql`a.actor`.as("decidedById"),
              decidedByName: sql`${r.name}`.as("decidedByName"),
              updatedAt: sql`${r.at}`.as("updatedAt"),
              savedRevision: sql`${draftRevision({
                db,
                org: sql`${importWriteList.organizationId}`,
                id: sql`${importWriteList.importId}`
              })}`.as("savedRevision"),
              lastSavedById: sql`a.actor`.as("lastSavedById"),
              lastSavedRevision: sql`${draftRevision({
                db,
                org: sql`${importWriteList.organizationId}`,
                id: sql`${importWriteList.importId}`
              })} - 1`.as("lastSavedRevision")
            })
            .from(sql`(SELECT ${r.actor} AS actor) AS a, ${listSource}`)
            .where(
              and(
                listed({ org: r.org, write: r.write, list: "Sets" }),
                sameChoices({ db, org: r.org, id: r.id, choices: r.choices, guard: r })
              )
            )
        )
        .onConflictDoUpdate({
          target: [importDecision.organizationId, importDecision.importId, importDecision.rowId],
          set: {
            decisionJson: sql`excluded.decisionJson`,
            decidedById: sql`excluded.decidedById`,
            decidedByName: sql`excluded.decidedByName`,
            updatedAt: sql`excluded.updatedAt`,
            savedRevision: sql`excluded.savedRevision`,
            lastSavedById: sql`excluded.lastSavedById`,
            lastSavedRevision: sql`excluded.lastSavedRevision`
          },
          setWhere: sql`${importDecision.decisionJson} IS NOT excluded.decisionJson`
        })
  })
  const clearDecisions = yield* Drizzle.statement({
    Request: SaveWrite,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .delete(importDecision)
        .where(
          and(
            eq(importDecision.organizationId, r.org),
            eq(importDecision.importId, r.id),
            inArray(importDecision.rowId, listValues({ db, org: r.org, write: r.write, list: "Clears" })),
            sameChoices({ db, org: r.org, id: r.id, choices: r.choices, guard: r })
          )
        )
  })
  const openRevision = yield* Drizzle.statement({
    Request: Scope,
    Result: S.Array(S.Struct({ revision: S.Int, saves: S.Int })),
    build: ({ request: r, db }) =>
      db
        .select({ revision: importDraft.revision, saves: importDraft.saves })
        .from(importDraft)
        .where(
          and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id), eq(importDraft.status, sql`'Open'`))
        )
  })

  // The open draft's revision and choices, and whether the stored items the save's judgement read are still so.
  const OpenChoices = S.Array(
    S.Struct({ revision: S.Int, saves: S.Int, choicesJson: S.String, itemsSame: S.BooleanFromBit })
  )
  const openChoices = yield* Drizzle.statement({
    Request: S.Struct({ ...Scope.fields, ...ItemsGuard.fields }),
    Result: OpenChoices,
    build: ({ request: r, db }) =>
      db
        .select({
          revision: importDraft.revision,
          saves: importDraft.saves,
          choicesJson: importDraft.choicesJson,
          itemsSame: sql`CASE WHEN ${itemsAsRead({ db, org: r.org, id: r.id, guard: r })} THEN 1 ELSE 0 END`.as(
            "itemsSame"
          )
        })
        .from(importDraft)
        .where(
          and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id), eq(importDraft.status, sql`'Open'`))
        )
  })

  const decide: ImportStoreShape["decide"] = dual(
    5,
    Effect.fn("Imports.decide")(
      function* (
        draft: Draft,
        actor: Member,
        delta: DecisionDelta,
        read: ItemsAsRead,
        expected: O.Option<ComparedAt>
      ): Effect.fn.Return<Decided, S.SchemaError | D1Error> {
        const at = yield* now
        const org = actor.organizationId
        const choices = draft.choicesJson
        const sets = yield* decisionPieces(delta.set)
        const cleared = yield* textPieces(delta.clear)
        const movedOn = (draftNow: { readonly revision: number; readonly saves: number }): boolean =>
          O.exists(expected, (compared) => compared.revision !== draftNow.revision || compared.saves !== draftNow.saves)
        if (sets.length + cleared.length === 0) {
          const open = yield* run(openRevision(Scope.make({ org, id: draft.id })))
          return O.match(A.head(open), {
            onNone: () => Decided.cases.Closed.make({}),
            onSome: (row) =>
              movedOn(row)
                ? Decided.cases.Moved.make({})
                : Decided.cases.Saved.make({ revision: row.revision, changed: false })
          })
        }
        const write = yield* random.uuidV4()
        const scope = { org, id: draft.id, write }
        const save = SaveWrite.make({ ...scope, choices, ...guardOf(write, read) })
        const put = {
          ...scope,
          expected: O.map(expected, (at) => at.revision),
          expectedSaves: O.map(expected, (at) => at.saves)
        }
        const reads = yield* putRead(scope, read)
        // The revision is read, then moved, and only for a delta that changes something; read again right after, it is
        // the revision these decisions are saved under, and a higher one than before says this save is what moved it.
        // The writes after it change no revision. One batch: nobody else's save can fall between the two reads, and
        // every write in it holds only while the choices and the stored items are those the save was judged against, and
        // writes from lists put only while the draft is at the revision its rows that waited were compared at, with no
        // other save since. Who last saved each row is written before the revision moves, so it reads the one the save
        // was made on; the count of saves after the first read, so that read is what the save was compared with.
        const answers = yield* batch([
          ...A.map(sets, (piece, seq) => putSets({ ...put, seq, piece })),
          ...A.map(cleared, (piece, seq) => putClears({ ...put, seq, piece })),
          ...reads,
          openChoices(save),
          touchDecisions({ ...save, ...Acting.ofMember(actor) }),
          bumpRevision(save),
          openChoices({ ...save, asked: false }),
          upsertDecisions({ ...save, ...Acting.ofMember(actor), at }),
          clearDecisions(save),
          countSave(save),
          dropLists({ org, write })
        ])
        // Only the two reads answer rows: the open draft's, before the revision was moved and after.
        const found = A.flatten(answers)
        return O.match(O.all([A.get(found, 0), A.get(found, 1)]), {
          onNone: () => Decided.cases.Closed.make({}),
          onSome: ([before, after]) =>
            before.choicesJson !== choices
              ? Decided.cases.Rematched.make({})
              : movedOn(before)
                ? Decided.cases.Moved.make({})
                : !before.itemsSame
                  ? Decided.cases.ItemsChanged.make({})
                  : Decided.cases.Saved.make({ revision: after.revision, changed: after.revision > before.revision })
        })
      },
      storageRefused({ step: "Imports.decide", during: "Write" })
    )
  )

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
          .select({
            id: sql`${r.activity}`.as("id"),
            organizationId: sql`${r.org}`.as("organizationId"),
            actorId: sql`${r.actor}`.as("actorId"),
            actorName: sql`${r.name}`.as("actorName"),
            action: sql`'Reopened'`.as("action"),
            detail: sql`''`.as("detail"),
            createdAt: sql`${r.at}`.as("createdAt"),
            fact: sql`${r.fact}`.as("fact")
          })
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
    Request: Scope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({ status: sql`'Open'`, revision: sql`${importDraft.revision} + 1` })
        .where(closed({ db, org: r.org, id: r.id }))
  })

  const reopen: ImportStoreShape["reopen"] = dual(
    3,
    Effect.fn("Imports.reopen")(
      function* (draft: Draft, actor: Member, options: { readonly audit: boolean }): Effect.fn.Return<void, D1Error> {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const line = reopenedLine(
          ReopenRequest.make({
            ...Acting.ofMember(actor),
            id: draft.id,
            activity,
            at,
            fact: (DraftStatus.is.TakenBack(draft.status)
              ? ActivityFact.cases.ReopenedAfterTakeBack
              : ActivityFact.cases.ReopenedForRows
            ).make({ fileName: draft.fileName })
          })
        )
        const open = reopenDraft(Scope.make({ org: actor.organizationId, id: draft.id }))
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

  return { dropLists, putRead, openRevision, decide, reopen, listOpen, listPast }
})
