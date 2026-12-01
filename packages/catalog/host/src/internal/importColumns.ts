/**
 * The columns people chose, a match of one field to a column, and what a review reads of stored items: a part of
 * `ImportStore.adapter.ts`. The one thing not to break: a match is one batch, written only while what it was worked
 * out from is still so.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"

import type { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CompareAtMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
import {
  planMatch,
  sameColumn,
  takenBackOfMatch,
  takenBackWords,
  withTakeBacks
} from "@inventory/catalog-domain/Import/Rematch.rules"
import type { ChoicesSaved } from "@inventory/catalog-domain/Import/values/ChoicesSaved.value"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportStoreKit } from "../ImportStore.adapter.ts"
import type { ImportLists } from "./importLists.ts"
import type { ImportReads } from "./importReads.ts"
import { storedItem } from "./itemRow.ts"
import { ownValue } from "./ownValue.ts"
import { piece } from "./pieces.ts"
import { storageRefused } from "./storage.ts"

class MatchContention extends S.TaggedError<MatchContention, { readonly brand: unique symbol }>()(
  "MatchContention",
  {}
) {}

/** The members that read and match columns, and the reads of stored items. */
export const columnsOf = (
  deps: ImportStoreKit &
    Pick<ImportReads, "findDraft" | "findCreatedRows" | "findStored"> &
    Pick<ImportLists, "dropLists" | "guardOf" | "putRead" | "itemsAsRead"> & {
      readonly decisions: ImportStoreShape["decisions"]
    }
) => {
  const {
    sql,
    batch,
    random,
    now,
    acting,
    Scope,
    Ids,
    DecisionEntry,
    ItemsGuard,
    MatchRequest,
    ChoicesJson,
    MovesJson,
    TakenBackJson,
    textPieces,
    decisionPieces,
    findDraft,
    findCreatedRows,
    findStored,
    dropLists,
    guardOf,
    putRead,
    itemsAsRead,
    decisions
  } = deps

  // -- Columns ---------------------------------------------------------------------------------------------------

  const choices = Effect.fn("Imports.choices")(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MappingChoice>, S.SchemaError> {
    return yield* S.decodeEffect(ChoicesJson)(draft.choicesJson)
  }, ownValue("Imports.choices: the import's stored choices did not read as ChoicesJson"))

  const moves = Effect.fn("Imports.moves")(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<ColumnMove>, S.SchemaError> {
    return yield* S.decodeEffect(MovesJson)(draft.movesJson)
  }, ownValue("Imports.moves: the import's stored column moves did not read as MovesJson"))

  const takenBack = Effect.fn("Imports.takenBack")(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MatchTakeBack>, S.SchemaError> {
    return yield* S.decodeEffect(TakenBackJson)(draft.takenBackJson)
  }, ownValue("Imports.takenBack: the import's stored taken-back matches did not read as TakenBackJson"))

  // The audit line, written only while the import is open at the revision and with the choices the match was worked
  // out from, and the stored items its review read are as read. It is the match's own row: every statement after it
  // checks it, as a confirm's do, so a match worked out from anything that changed since writes nothing at all.
  const matchedLine = D1.statement({
    Request: S.Struct({ ...MatchRequest.fields, ...ItemsGuard.fields }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Matched a column', ${r.detail}, ${r.at}
        WHERE EXISTS (SELECT 1 FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open'
          AND revision = ${r.revision} AND choicesJson = ${r.before})
          AND ${itemsAsRead(r.org, r.id, r)}`
  })
  const thisMatch: {
    (activity: string): (org: string) => Statement.Fragment
    (org: string, activity: string): Statement.Fragment
  } = dual(
    2,
    (org: string, activity: string): Statement.Fragment =>
      sql`EXISTS (SELECT 1 FROM activity WHERE organizationId = ${org} AND id = ${activity})`
  )
  // The choices, the moves and what was taken back that the match leaves, at the revision it moves the draft to,
  // under the same condition and only when this batch wrote the match's audit line.
  const saveChoice = D1.statement({
    Request: S.Struct({ ...MatchRequest.fields, choices: ChoicesJson, moves: MovesJson, takenBack: TakenBackJson }),
    Result: Ids,
    execute: (r) => sql`UPDATE importDraft SET choicesJson = ${r.choices}, movesJson = ${r.moves},
          takenBackJson = ${r.takenBack}, revision = revision + 1
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'open' AND revision = ${r.revision}
          AND choicesJson = ${r.before} AND ${thisMatch(r.org, r.activity)}
        RETURNING id`
  })
  // The stored decisions the match takes back, as the match worked them out, whoever made them (who made them
  // stays); only when this batch wrote the match's audit line. Each entry of the piece finds its row by the key first
  // (the CROSS JOIN keeps that order, LIMIT -1 keeps the subquery whole), and the rows found are written by rowid:
  // a match that rewrites every row of a large file reads each row once a piece, never once for each entry.
  const rewriteDecisions = D1.statement({
    Request: S.Struct({ org: OrganizationId, id: S.String, activity: S.String, entries: piece(DecisionEntry) }),
    Result: NoRows,
    execute: (r) => sql`UPDATE importDecision SET decisionJson = e.json
        FROM (SELECT found.rowid AS at, json_extract(j.value, '$.json') AS json FROM json_each(${r.entries}) AS j
          CROSS JOIN importDecision AS found ON found.organizationId = ${r.org} AND found.importId = ${r.id}
            AND found.rowId = json_extract(j.value, '$.rowId') LIMIT -1) AS e
        WHERE importDecision.rowid = e.at AND importDecision.organizationId = ${r.org}
          AND ${thisMatch(r.org, r.activity)}`
  })

  const matchColumn: ImportStoreShape["matchColumn"] = dual(
    5,
    Effect.fn("Imports.matchColumn")(
      function* (
        draft: Draft,
        actor: Member,
        choice: { readonly field: Field; readonly column: O.Option<number> },
        detail: string,
        compare: CompareAtMatch
      ): Effect.fn.Return<ChoicesSaved, S.SchemaError | SqlError.SqlError | D1Error | StorageUnavailable> {
        const org = actor.organizationId
        // Worked out from the draft, its decisions and the stored items its review read, and written in one atomic batch
        // only while all of them are still as read: a save, a match or an item change that lands in between makes the
        // batch write nothing, and the match is worked out again, at most `draftTries` times (then `busy`).
        const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
          ChoicesSaved,
          MatchContention | S.SchemaError | SqlError.SqlError | D1Error | StorageUnavailable
        > {
          const found = yield* findDraft(Scope.make({ org, id: draft.id }, { disableChecks: true }))
          if (O.isNone(found) || !DraftStatus.is.open(found.value.status)) return "closed" as const
          const current = found.value
          const before = yield* S.decodeEffect(ChoicesJson)(current.choicesJson)
          // Choices that are already so are not a change: no audit line and no new revision.
          if (A.some(before, (old) => old.field === choice.field && sameColumn(old.column, choice.column))) {
            return "same" as const
          }
          const head = yield* S.decodeEffect(StagedHeadJson)(current.headJson)
          const stored = yield* decisions(draft.id, org)
          const kept = yield* takenBack(current)
          const plan = yield* planMatch({
            head,
            choices: before,
            moves: yield* moves(current),
            decisions: stored.decisions,
            savedAt: stored.savedAt,
            choice,
            revision: current.revision,
            compare
          })
          const took = takenBackOfMatch({
            revision: plan.at,
            by: actor.name,
            matched: choice.field,
            reads: plan.reads,
            savedAt: stored.savedAt,
            notApplied: plan.notApplied
          })
          const at = yield* now
          const activity = yield* random.uuidV4()
          const request = {
            ...acting(actor),
            id: draft.id,
            revision: current.revision,
            before: current.choicesJson,
            activity,
            detail: `${detail}${takenBackWords(took)}`,
            at
          }
          // A match that compared nothing read nothing: its guard holds over the empty read.
          const read = O.match(plan.read, { onNone: () => noItemsRead, onSome: identity })
          const reads = yield* putRead({ org, id: draft.id, write: activity }, read)
          const rewrites = yield* decisionPieces(plan.rewrites)
          const answers = yield* batch([
            ...reads,
            matchedLine({ ...request, ...guardOf(activity, read) }),
            saveChoice({
              ...request,
              choices: plan.choices,
              moves: plan.moves,
              takenBack: withTakeBacks({ kept, added: took })
            }),
            ...A.map(rewrites, (entries) => rewriteDecisions({ org, id: draft.id, activity, entries })),
            dropLists({ org, write: activity })
          ])
          // Only the draft's own update answers a row, and only when this batch was the match.
          if (A.some(answers, A.isReadonlyArrayNonEmpty)) return "saved" as const
          return yield* MatchContention.make({})
        })
        return yield* attempt().pipe(
          Effect.retry({ schedule: Schedule.recurs(draftTries - 1), while: S.is(MatchContention) }),
          Effect.catchTag("MatchContention", () => Effect.succeed("busy" as const))
        )
      },
      storageRefused({ step: "Imports.matchColumn", during: "write" })
    )
  )

  const createdRows: ImportStoreShape["createdRows"] = dual(
    2,
    Effect.fn("Imports.createdRows")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<
        ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>,
        S.SchemaError | SqlError.SqlError
      > {
        return yield* findCreatedRows(Scope.make({ org: organizationId, id: importId }, { disableChecks: true }))
      },
      storageRefused({ step: "Imports.createdRows", during: "read" })
    )
  )

  const storedAmong: ImportStoreShape["storedAmong"] = dual(
    2,
    Effect.fn("Imports.storedAmong")(
      function* (
        keys: ReadonlyArray<string>,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<StoredItem>, S.SchemaError | SqlError.SqlError> {
        // The keys travel as one JSON value per piece, each piece its own statement of two bound values.
        const pieces = yield* textPieces(keys)
        const found = yield* Effect.forEach(pieces, (some) => findStored({ org: organizationId, keys: some }), {
          concurrency: 1
        })
        return A.map(A.flatten(found), storedItem)
      },
      storageRefused({ step: "Imports.storedAmong", during: "read" })
    )
  )

  const findFixed = SqlSchema.findOne({
    Request: Scope,
    Result: S.Struct({ rows: S.Int, cells: S.Int }),
    execute: ({ org, id }) =>
      sql`SELECT COUNT(DISTINCT c.rowNumber || '.' || c.part) AS rows, COUNT(*) AS cells FROM importChange c
          JOIN importOutcome o ON o.organizationId = c.organizationId AND o.importId = c.importId
            AND o.rowNumber = c.rowNumber AND o.part = c.part
          WHERE c.organizationId = ${org} AND c.importId = ${id} AND c.how = 'applied by a rule'
            AND o.outcome IN ('created', 'updated')`
  })

  return { choices, moves, takenBack, matchColumn, createdRows, storedAmong, findFixed }
}
