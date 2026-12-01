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
import type * as Statement from "effect/sql/Statement"

import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { ComparedAt } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Decided } from "@inventory/catalog-domain/Import/values/Decided.value"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import type { ImportListQuery } from "@inventory/catalog-domain/Import/values/ImportListQuery.value"
import { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import type { ImportStoreKit } from "../ImportStore.adapter.ts"
import type { ItemsGuard } from "../ImportStore.adapter.ts"
import type { ImportReads } from "./importReads.ts"
import { Acting } from "./importRows.ts"
import { piece } from "./pieces.ts"
import { storageRefused } from "./storage.ts"

const ListName = LiteralKit(["sets", "clears", "keys", "items", "created", "suggestions"]).pipe(
  S.annotate({
    identifier: "@beep/inventory/catalog/host/internal/importLists/ListName",
    description: "Which list of values a save, match or confirm stages for its batch"
  })
)
type ListName = typeof ListName.Type

/** The write lists and their guard, and the members that save, reopen and list. */
export const listsOf = (deps: ImportStoreKit & Pick<ImportReads, "findOpen" | "countOpen">) => {
  const {
    sql,
    batch,
    run,
    random,
    now,
    Scope,
    DecisionEntry,
    ItemRead,
    CreatedRead,
    ItemsGuard,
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
  const listCodecs = {
    sets: piece(DecisionEntry),
    clears: piece(S.String),
    keys: piece(S.String),
    items: piece(ItemRead),
    created: piece(CreatedRead),
    suggestions: piece(S.String)
  } satisfies Record<ListName, S.Codec<unknown, string>>
  type ListPiece<Name extends ListName> = (typeof listCodecs)[Name]["Type"]
  const putListOf = <Name extends ListName>(list: Name) => {
    const codec: S.Codec<ListPiece<ListName>, string> = listCodecs[list]
    const put = D1.statement({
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
      execute: (r) => sql`INSERT INTO importWriteList (organizationId, importId, writeId, list, seq, piece)
          SELECT organizationId, id, ${r.write}, ${r.list}, ${r.seq}, ${r.piece} FROM importDraft
          WHERE organizationId = ${r.org} AND id = ${r.id} AND revision = coalesce(${r.expected}, revision)
            AND saves = coalesce(${r.expectedSaves}, saves)`
    })
    return (
      request: Omit<Parameters<typeof put>[0], "list" | "piece"> & {
        readonly piece: ListPiece<Name>
      }
    ) => put({ ...request, list })
  }
  const putSets = putListOf(ListName.Enum.sets)
  const putClears = putListOf(ListName.Enum.clears)
  const putKeys = putListOf(ListName.Enum.keys)
  const putItems = putListOf(ListName.Enum.items)
  const putCreated = putListOf(ListName.Enum.created)
  const putSuggestions = putListOf(ListName.Enum.suggestions)
  const dropLists = D1.statement({
    Request: S.Struct({ org: OrganizationId, write: S.String }),
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importWriteList WHERE organizationId = ${r.org} AND writeId = ${r.write}`
  })
  // One of a write's lists, as a FROM clause and its condition: `j.value` is one value of it, `w` the piece it is in.
  const inList: {
    (write: string, list: ListName): (org: string) => Statement.Fragment
    (org: string, write: string, list: ListName): Statement.Fragment
  } = dual(
    3,
    (
      org: string,
      write: string,
      list: ListName
    ): Statement.Fragment => sql`importWriteList AS w, json_each(w.piece) AS j
      WHERE w.organizationId = ${org} AND w.writeId = ${write} AND w.list = ${list}`
  )

  // A decision differs from what is stored when the row has none yet, or a different one.
  const differs: {
    (write: string): (org: string) => Statement.Fragment
    (org: string, write: string): Statement.Fragment
  } = dual(
    2,
    (org: string, write: string): Statement.Fragment => sql`EXISTS (SELECT 1 FROM ${inList(org, write, "sets")}
      AND NOT EXISTS (SELECT 1 FROM importDecision d WHERE d.organizationId = w.organizationId
        AND d.importId = w.importId AND d.rowId = json_extract(j.value, '$.rowId')
        AND d.decisionJson = json_extract(j.value, '$.json')))`
  )
  const clears: {
    (id: string, write: string): (org: string) => Statement.Fragment
    (org: string, id: string, write: string): Statement.Fragment
  } = dual(
    3,
    (org: string, id: string, write: string): Statement.Fragment => sql`EXISTS (SELECT 1 FROM importDecision
      WHERE organizationId = ${org} AND importId = ${id} AND rowId IN (SELECT j.value FROM ${inList(org, write, "clears")}))`
  )
  const guardOf: {
    (read: ItemsAsRead): (write: string) => ItemsGuard
    (write: string, read: ItemsAsRead): ItemsGuard
  } = dual(2, (write: string, read: ItemsAsRead): ItemsGuard =>
    ItemsGuard.make(
      {
        write,
        asked: read.asked,
        found: read.items.length,
        createdCount: read.created.length,
        suggestionCount: read.suggestions.length
      },
      { disableChecks: true }
    )
  )
  // The statements that put what a judgement read where the guard below reads it, at whatever revision the draft is.
  const putRead: {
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
  } = dual(
    2,
    Effect.fnUntraced(function* (
      scope: { readonly org: OrganizationId; readonly id: string; readonly write: string },
      read: ItemsAsRead
    ): Effect.fn.Return<ReadonlyArray<Pending<readonly []>>, S.SchemaError> {
      if (ItemsAsRead.guards.skipped(read)) return []
      // What a judgement read is put whatever the draft's revision: the guard that reads it is what holds the save.
      const atAnyRevision = { expected: O.none<number>(), expectedSaves: O.none<number>() }
      const keys = yield* textPieces(read.keys)
      const items = yield* itemReadPieces(A.map(read.items, (item) => ItemRead.make(item, { disableChecks: true })))
      const created = yield* createdReadPieces(
        A.map(read.created, (row) => CreatedRead.make(row, { disableChecks: true }))
      )
      const suggestions = yield* textPieces(read.suggestions)
      return [
        ...A.map(keys, (piece, seq) => putKeys({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(items, (piece, seq) => putItems({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(created, (piece, seq) => putCreated({ ...scope, seq, piece, ...atAnyRevision })),
        ...A.map(suggestions, (piece, seq) => putSuggestions({ ...scope, seq, piece, ...atAnyRevision }))
      ]
    })
  )
  // What the judgement read of import `id` is still so: the organization's items under those keys exactly the ones
  // read, each still at the revision read (one edited, replaced, created or taken back since makes this false); the
  // import's created rows exactly those read (a take-back marks them); its suggestions exactly those read (a request
  // for suggestions stores more, and storing one moves no revision). A count and a check of each, so nothing is
  // missed.
  const itemsAsRead: {
    (id: string, guard: ItemsGuard.Encoded): (org: string) => Statement.Fragment
    (org: string, id: string, guard: ItemsGuard.Encoded): Statement.Fragment
  } = dual(3, (org: string, id: string, guard: ItemsGuard.Encoded): Statement.Fragment => {
    if (guard.asked === 0) return sql`1=1`
    const eachThere: {
      (there: Statement.Fragment): (list: ListName) => Statement.Fragment
      (list: ListName, there: Statement.Fragment): Statement.Fragment
    } = dual(
      2,
      (list: ListName, there: Statement.Fragment): Statement.Fragment =>
        sql`NOT EXISTS (SELECT 1 FROM ${inList(org, guard.write, list)} AND NOT ${there})`
    )
    const created = sql`(SELECT COUNT(*) FROM importOutcome WHERE organizationId = ${org} AND importId = ${id}
        AND outcome = 'created') = ${guard.createdCount}`
    // Only the rows that read as a whole suggestion (`suggestionFromStored`: a column one with its column, any other
    // with its row), the rows the judgement can have read: a stored row that is never shown is never counted, or
    // the import would read as busy for good.
    const suggestions = sql`(SELECT COUNT(*) FROM importSuggestion WHERE organizationId = ${org}
        AND importId = ${id} AND (CASE WHEN kind = 'column' THEN columnIndex IS NOT NULL
          ELSE rowId <> '' AND rowNumber IS NOT NULL END)) = ${guard.suggestionCount}`
    const items = sql`(SELECT COUNT(*) FROM item WHERE organizationId = ${org}
        AND skuKey IN (SELECT j.value FROM ${inList(org, guard.write, "keys")})) = ${guard.found}`
    return sql.and([
      items,
      eachThere(
        "items",
        sql`EXISTS (SELECT 1 FROM item i WHERE i.organizationId = w.organizationId
            AND i.id = json_extract(j.value, '$.id') AND i.revision = json_extract(j.value, '$.revision'))`
      ),
      created,
      eachThere(
        "created",
        sql`EXISTS (SELECT 1 FROM importOutcome o WHERE o.organizationId = w.organizationId
            AND o.importId = w.importId AND o.outcome = 'created'
            AND o.rowNumber = json_extract(j.value, '$.rowNumber') AND o.part = json_extract(j.value, '$.part'))`
      ),
      suggestions,
      eachThere(
        "suggestions",
        sql`EXISTS (SELECT 1 FROM importSuggestion s WHERE s.organizationId = w.organizationId
            AND s.importId = w.importId AND s.id = j.value)`
      )
    ])
  })

  // The draft is open, its column choices are still those the save's decisions were judged against, and the stored
  // items that judgement read are as read: a match or an item change since writes nothing of the save. Part of every
  // statement that writes it, so neither falls in between.
  const sameChoices: {
    (id: string, choices: string, guard: ItemsGuard.Encoded): (org: string) => Statement.Fragment
    (org: string, id: string, choices: string, guard: ItemsGuard.Encoded): Statement.Fragment
  } = dual(
    4,
    (org: string, id: string, choices: string, guard: ItemsGuard.Encoded): Statement.Fragment =>
      sql`EXISTS (SELECT 1 FROM importDraft
      WHERE organizationId = ${org} AND id = ${id} AND status = 'open' AND choicesJson = ${choices})
      AND ${itemsAsRead(org, id, guard)}`
  )
  // Bumps the revision only when the save changes something, before the writes below make it true.
  const bumpRevision = D1.statement({
    Request: SaveWrite,
    Result: NoRows,
    execute: (r) => sql`UPDATE importDraft SET revision = revision + 1
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND choicesJson = ${r.choices}
          AND ${itemsAsRead(r.org, r.id, r)} AND (${differs(r.org, r.write)} OR ${clears(r.org, r.id, r.write)})`
  })
  // Every stored row the save names was last saved by its sender, on the revision the draft is at before the save
  // moves it, whether or not the save changes it: a person who sends exactly what is stored decided the row too.
  // Before the revision is moved, so it reads the revision the save was made on.
  const touchDecisions = D1.statement({
    Request: S.Struct({ ...SaveWrite.fields, ...Acting.fields }),
    Result: NoRows,
    execute: (r) => sql`UPDATE importDecision SET lastSavedById = ${r.actor},
          lastSavedRevision = (SELECT d.revision FROM importDraft d
            WHERE d.organizationId = ${r.org} AND d.id = ${r.id})
        WHERE organizationId = ${r.org} AND importId = ${r.id}
          AND rowId IN (SELECT json_extract(j.value, '$.rowId') FROM ${inList(r.org, r.write, "sets")})
          AND ${sameChoices(r.org, r.id, r.choices, r)}`
  })
  // One more save has named a row of the draft: what a save whose rows waited checks it was compared at.
  const countSave = D1.statement({
    Request: SaveWrite,
    Result: NoRows,
    execute: (r) => sql`UPDATE importDraft SET saves = saves + 1
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND choicesJson = ${r.choices}
          AND ${itemsAsRead(r.org, r.id, r)}
          AND (EXISTS (SELECT 1 FROM ${inList(r.org, r.write, "sets")})
            OR EXISTS (SELECT 1 FROM ${inList(r.org, r.write, "clears")}))`
  })
  const upsertDecisions = D1.statement({
    Request: S.Struct({ ...SaveWrite.fields, ...Acting.fields, at: D1Instant }),
    Result: NoRows,
    // The same decision sent again leaves the row (who made it, and the revision it was saved at) as it is. Saved at
    // the revision this save moved the draft to, the statement before; a row new or changed moved it by one, so the
    // revision it was made on is one less.
    execute: (r) => sql`INSERT INTO importDecision (importId, organizationId, rowId, decisionJson, decidedById,
          decidedByName, updatedAt, savedRevision, lastSavedById, lastSavedRevision)
        SELECT ${r.id}, ${r.org}, json_extract(j.value, '$.rowId'), json_extract(j.value, '$.json'), a.actor,
          ${r.name}, ${r.at}, (SELECT d.revision FROM importDraft d
            WHERE d.organizationId = w.organizationId AND d.id = w.importId), a.actor,
          (SELECT d.revision - 1 FROM importDraft d WHERE d.organizationId = w.organizationId AND d.id = w.importId)
        FROM (SELECT ${r.actor} AS actor) AS a, ${inList(r.org, r.write, "sets")}
          AND ${sameChoices(r.org, r.id, r.choices, r)}
        ON CONFLICT (organizationId, importId, rowId) DO UPDATE SET decisionJson = excluded.decisionJson,
          decidedById = excluded.decidedById, decidedByName = excluded.decidedByName, updatedAt = excluded.updatedAt,
          savedRevision = excluded.savedRevision, lastSavedById = excluded.lastSavedById,
          lastSavedRevision = excluded.lastSavedRevision
        WHERE importDecision.decisionJson IS NOT excluded.decisionJson`
  })
  const clearDecisions = D1.statement({
    Request: SaveWrite,
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importDecision WHERE organizationId = ${r.org} AND importId = ${r.id}
        AND rowId IN (SELECT j.value FROM ${inList(r.org, r.write, "clears")})
        AND ${sameChoices(r.org, r.id, r.choices, r)}`
  })
  const openRevision = D1.statement({
    Request: Scope,
    Result: S.Array(S.Struct({ revision: S.Int, saves: S.Int })),
    execute: (r) => sql`SELECT revision, saves FROM importDraft
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'`
  })

  // The open draft's revision and choices, and whether the stored items the save's judgement read are still so.
  const OpenChoices = S.Array(
    S.Struct({ revision: S.Int, saves: S.Int, choicesJson: S.String, itemsSame: S.BooleanFromBit })
  )
  const openChoices = D1.statement({
    Request: S.Struct({ ...Scope.fields, ...ItemsGuard.fields }),
    Result: OpenChoices,
    execute: (r) => sql`SELECT revision, saves, choicesJson,
          CASE WHEN ${itemsAsRead(r.org, r.id, r)} THEN 1 ELSE 0 END AS itemsSame
        FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'`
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
          const open = yield* run(openRevision(Scope.make({ org, id: draft.id }, { disableChecks: true })))
          return O.match(A.head(open), {
            onNone: () => Decided.cases.closed.make({}),
            onSome: (row) =>
              movedOn(row)
                ? Decided.cases.moved.make({})
                : Decided.cases.saved.make({ revision: row.revision, changed: false })
          })
        }
        const write = yield* random.uuidV4()
        const scope = { org, id: draft.id, write }
        const save = SaveWrite.make({ ...scope, choices, ...guardOf(write, read) }, { disableChecks: true })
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
          onNone: () => Decided.cases.closed.make({}),
          onSome: ([before, after]) =>
            before.choicesJson !== choices
              ? Decided.cases.rematched.make({})
              : movedOn(before)
                ? Decided.cases.moved.make({})
                : !before.itemsSame
                  ? Decided.cases.itemsChanged.make({})
                  : Decided.cases.saved.make({ revision: after.revision, changed: after.revision > before.revision })
        })
      },
      storageRefused({ step: "Imports.decide", during: "write" })
    )
  )

  const reopenedLine = D1.statement({
    Request: ReopenRequest,
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Reopened an import', ${r.detail}, ${r.at}
        WHERE EXISTS (SELECT 1 FROM importDraft
          WHERE organizationId = ${r.org} AND id = ${r.id} AND status IN ('imported', 'takenBack'))`
  })
  const reopenDraft = D1.statement({
    Request: Scope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importDraft SET status = 'open', revision = revision + 1
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status IN ('imported', 'takenBack')`
  })

  const reopen: ImportStoreShape["reopen"] = dual(
    3,
    Effect.fn("Imports.reopen")(
      function* (draft: Draft, actor: Member, options: { readonly audit: boolean }): Effect.fn.Return<void, D1Error> {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const detail = DraftStatus.is.takenBack(draft.status)
          ? `${draft.fileName}: to review again after it was taken back`
          : `${draft.fileName}: to fix the rows that were not imported`
        const line = reopenedLine(
          ReopenRequest.make({ ...Acting.ofMember(actor), id: draft.id, activity, detail, at }, { disableChecks: true })
        )
        const open = reopenDraft(Scope.make({ org: actor.organizationId, id: draft.id }, { disableChecks: true }))
        yield* batch(options.audit ? [line, open] : [open])
      },
      storageRefused({ step: "Imports.reopen", during: "write" })
    )
  )

  const listOpen = Effect.fn("Imports.listOpen")(
    function* ({
      organizationId,
      limit
    }: ImportListQuery): Effect.fn.Return<
      { readonly drafts: ReadonlyArray<Draft>; readonly total: number },
      S.SchemaError | SqlError.SqlError | Cause.NoSuchElementError
    > {
      const drafts = yield* findOpen({ org: organizationId, limit })
      const total = yield* countOpen(organizationId)
      return { drafts, total: total.n }
    },
    storageRefused({ step: "Imports.listOpen", during: "read" })
  )

  // Each import with at least one confirm, by its last one. Its items are counted from the item table, so a
  // take-back or a later edit shows as it is stored, not as the confirm once said.
  const findPast = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, limit: S.Int }),
    Result: PastImport,
    execute: ({ org, limit }) =>
      sql`SELECT d.id, d.fileName, d.rowCount, d.status, b.confirmedByName, b.confirmedAt, b.notImported,
            (SELECT COUNT(*) FROM item i WHERE i.organizationId = d.organizationId AND i.importId = d.id) AS items
          FROM importDraft d
          JOIN importBatch b ON b.organizationId = d.organizationId AND b.importId = d.id
          WHERE d.organizationId = ${org}
            AND b.rowid = (SELECT x.rowid FROM importBatch x
              WHERE x.organizationId = d.organizationId AND x.importId = d.id
              ORDER BY x.confirmedAt DESC, x.rowid DESC LIMIT 1)
          ORDER BY b.confirmedAt DESC, b.rowid DESC LIMIT ${limit}`
  })
  const countPast = SqlSchema.findOne({
    Request: OrganizationId,
    Result: S.Struct({ n: S.Int }),
    execute: (org) => sql`SELECT COUNT(DISTINCT importId) AS n FROM importBatch WHERE organizationId = ${org}`
  })
  const listPast = Effect.fn("Imports.listPast")(
    function* ({
      organizationId,
      limit
    }: ImportListQuery): Effect.fn.Return<
      { readonly imports: ReadonlyArray<PastImport>; readonly total: number },
      S.SchemaError | SqlError.SqlError | Cause.NoSuchElementError
    > {
      const imports = yield* findPast({ org: organizationId, limit })
      const total = yield* countPast(organizationId)
      return { imports, total: total.n }
    },
    storageRefused({ step: "Imports.listPast", during: "read" })
  )

  return { dropLists, guardOf, putRead, itemsAsRead, openRevision, decide, reopen, listOpen, listPast }
}

/** What `listsOf` gives. */
export type ImportLists = ReturnType<typeof listsOf>
