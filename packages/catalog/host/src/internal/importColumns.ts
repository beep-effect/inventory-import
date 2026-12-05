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

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { matchActivityFact } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { CompareAtMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
import { planMatch, sameColumn, takenBackOfMatch, withTakeBacks } from "@inventory/catalog-domain/Import/Rematch.rules"
import type { ChoicesSaved } from "@inventory/catalog-domain/Import/values/ChoicesSaved.value"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "./identity.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportLists } from "./importLists.ts"
import type { ImportReads } from "./importReads.ts"
import { Acting } from "./importRows.ts"
import { ownValue } from "./ownValue.ts"
import { piece } from "./pieces.ts"
import { storageRefused } from "./storage.ts"

class MatchContention extends S.TaggedError<MatchContention, { readonly brand: unique symbol }>(
  $I.id("MatchContention")
)("MatchContention", {}, { description: "The draft changed while the column match was being saved." }) {}

/**
 * The members that read and match columns, and the reads of stored items.
 *
 * @category converting
 */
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

  // The audit line, written only while the import is open at the revision and with the choices the match was worked
  // out from, and the stored items its review read are as read. It is the match's own row: every statement after it
  // checks it, as a confirm's do, so a match worked out from anything that changed since writes nothing at all.
  const matchedLine = D1.statement({
    Request: S.Struct({ ...MatchRequest.fields, ...ItemsGuard.fields }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, fact)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Matched', '', ${r.at}, ${r.fact}
        WHERE EXISTS (SELECT 1 FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'Open'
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
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'Open' AND revision = ${r.revision}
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
        _detail: string,
        compare: CompareAtMatch
      ): Effect.fn.Return<ChoicesSaved, S.SchemaError | SqlError.SqlError | D1Error | StorageUnavailable> {
        const org = actor.organizationId
        // Worked out from the draft, its decisions and the stored items its review read, and written in one atomic batch
        // only while all of them are still as read: a save, a match or an item change that lands in between makes the
        // batch write nothing, and the match is worked out again, at most `draftTries` times (then `"Busy"`).
        const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
          ChoicesSaved,
          MatchContention | S.SchemaError | SqlError.SqlError | D1Error | StorageUnavailable
        > {
          const found = yield* findDraft(Scope.make({ org, id: draft.id }))
          if (O.isNone(found) || !DraftStatus.is.Open(found.value.status)) return "Closed" as const
          const current = found.value
          const before = yield* S.decodeEffect(ChoicesJson)(current.choicesJson)
          // Choices that are already so are not a change: no audit line and no new revision.
          if (A.some(before, (old) => old.field === choice.field && sameColumn(old.column, choice.column))) {
            return "Same" as const
          }
          const head = yield* Draft.stagedHead(current)
          const stored = yield* decisions(draft.id, org)
          const kept = current.takenBack
          const plan = yield* planMatch({
            head,
            choices: before,
            moves: current.moves,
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
            ...Acting.ofMember(actor),
            id: draft.id,
            revision: current.revision,
            before: current.choicesJson,
            activity,
            fact: matchActivityFact({
              fileName: current.fileName,
              fields: [
                {
                  key: choice.field,
                  column: O.flatMap(choice.column, (index) => A.findFirst(head.columns, (one) => one.index === index))
                }
              ],
              took
            }),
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
          if (A.some(answers, A.isReadonlyArrayNonEmpty)) return "Saved" as const
          return yield* MatchContention.make({})
        })
        return yield* attempt().pipe(
          Effect.retry({ schedule: Schedule.recurs(draftTries - 1), while: S.is(MatchContention) }),
          Effect.catchTag("MatchContention", () => Effect.succeed("Busy" as const))
        )
      },
      storageRefused({ step: "Imports.matchColumn", during: "Write" })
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
        S.SchemaError | SqlError.SqlError | D1Error
      > {
        return yield* findCreatedRows(Scope.make({ org: organizationId, id: importId }))
      },
      storageRefused({ step: "Imports.createdRows", during: "Read" })
    )
  )

  const storedAmong: ImportStoreShape["storedAmong"] = dual(
    2,
    Effect.fn("Imports.storedAmong")(
      function* (
        keys: ReadonlyArray<string>,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<StoredItem>, S.SchemaError | SqlError.SqlError | D1Error> {
        // The keys travel as one JSON value per piece, each piece its own statement of two bound values.
        const pieces = yield* textPieces(keys)
        const found = yield* Effect.forEach(pieces, (some) => findStored({ org: organizationId, keys: some }), {
          concurrency: 1
        })
        return A.flatten(found)
      },
      storageRefused({ step: "Imports.storedAmong", during: "Read" })
    )
  )

  // Only the changes of the confirm in force, the newest (the outcome rows are its): a confirm taken back and made
  // again wrote its own, and the result never adds the two up.
  const findFixed = SqlSchema.findOne({
    Request: Scope,
    Result: S.Struct({ rows: S.Int, cells: S.Int }),
    execute: ({ org, id }) =>
      sql`SELECT COUNT(DISTINCT c.rowNumber || '.' || c.part) AS rows, COUNT(*) AS cells FROM importChange c
          JOIN importOutcome o ON o.organizationId = c.organizationId AND o.importId = c.importId
            AND o.rowNumber = c.rowNumber AND o.part = c.part
          WHERE c.organizationId = ${org} AND c.importId = ${id} AND c.how IN ('AppliedByRule', 'appliedByRule')
            AND o.outcome IN ('Created', 'Updated')
            AND c.batchId = (SELECT b.id FROM importBatch b WHERE b.organizationId = ${org} AND b.importId = ${id}
              ORDER BY b.confirmedAt DESC, b.id DESC LIMIT 1)`
  })

  return { choices, matchColumn, createdRows, storedAmong, findFixed }
}
