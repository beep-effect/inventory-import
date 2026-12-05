/**
 * The columns people chose, a match of one field to a column, and what a review reads of stored items: a part of
 * `ImportStore.adapter.ts`. The one thing not to break: a match is one batch, written only while what it was worked
 * out from is still so.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, desc, eq, exists, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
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

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { $I } from "./identity.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { Scope } from "./importKit.ts"
import type { ImportLists } from "./importLists.ts"
import { guardOf, itemsAsRead } from "./importLists.ts"
import type { ImportReads } from "./importReads.ts"
import { Acting } from "./importRows.ts"
import { ownValue } from "./ownValue.ts"
import { piece } from "./pieces.ts"
import { storageRefused } from "./storage.ts"

class MatchContention extends S.TaggedError<MatchContention, { readonly brand: unique symbol }>(
  $I.id("MatchContention")
)("MatchContention", {}, { description: "The draft changed while the column match was being saved." }) {}

// The match's own audit line is stored: every statement of a match after it checks it.
const thisMatch = (input: { readonly db: DrizzleBuilders; readonly org: string; readonly activity: string }): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(activity)
      .where(and(eq(activity.organizationId, input.org), eq(activity.id, input.activity)))
  )
// The draft is open at the revision and with the choices the match was worked out from.
const matchedFrom = (input: {
  readonly org: string
  readonly id: string
  readonly revision: number
  readonly before: string
}): SQL | undefined =>
  and(
    eq(importDraft.organizationId, input.org),
    eq(importDraft.id, input.id),
    eq(importDraft.status, sql`'Open'`),
    eq(importDraft.revision, input.revision),
    eq(importDraft.choicesJson, input.before)
  )

/**
 * What `columnsOf` gives: the members that read and match columns, and the count of what rules fixed.
 *
 * @category models
 */
export interface ImportColumns extends Pick<
  ImportStoreShape,
  "choices" | "matchColumn" | "createdRows" | "storedAmong"
> {
  readonly findFixed: (
    request: Scope
  ) => Effect.Effect<
    { readonly rows: number; readonly cells: number },
    S.SchemaError | D1Error | Cause.NoSuchElementError
  >
}

/**
 * The members that read and match columns, and the reads of stored items, their statements resolved once.
 *
 * @category constructors
 */
export const columnsOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit &
    Pick<ImportReads, "findDraft" | "findCreatedRows" | "findStored"> &
    Pick<ImportLists, "dropLists" | "putRead"> & {
      readonly decisions: ImportStoreShape["decisions"]
    }
): Effect.fn.Return<ImportColumns, never, Drizzle> {
  const {
    query,
    batch,
    random,
    now,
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
    putRead,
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
  const matchedLine = yield* Drizzle.statement({
    Request: S.Struct({ ...MatchRequest.fields, ...ItemsGuard.fields }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(activity).select(
        db
          .select({
            id: sql`${r.activity}`.as("id"),
            organizationId: sql`${r.org}`.as("organizationId"),
            actorId: sql`${r.actor}`.as("actorId"),
            actorName: sql`${r.name}`.as("actorName"),
            action: sql`'Matched'`.as("action"),
            detail: sql`''`.as("detail"),
            createdAt: sql`${r.at}`.as("createdAt"),
            fact: sql`${r.fact}`.as("fact")
          })
          .from(sql`(SELECT 1)`)
          .where(
            and(
              exists(
                db
                  .select({ one: sql`1` })
                  .from(importDraft)
                  .where(matchedFrom(r))
              ),
              itemsAsRead({ db, org: r.org, id: r.id, guard: r })
            )
          )
      )
  })
  // The choices, the moves and what was taken back that the match leaves, at the revision it moves the draft to,
  // under the same condition and only when this batch wrote the match's audit line.
  const saveChoice = yield* Drizzle.statement({
    Request: S.Struct({ ...MatchRequest.fields, choices: ChoicesJson, moves: MovesJson, takenBack: TakenBackJson }),
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({
          choicesJson: r.choices,
          movesJson: r.moves,
          takenBackJson: r.takenBack,
          revision: sql`${importDraft.revision} + 1`
        })
        .where(and(matchedFrom(r), thisMatch({ db, org: r.org, activity: r.activity })))
        .returning({ id: importDraft.id })
  })
  // The stored decisions the match takes back, as the match worked them out, whoever made them (who made them
  // stays); only when this batch wrote the match's audit line. Each entry of the piece finds its row by the key first
  // (the CROSS JOIN keeps that order, LIMIT -1 keeps the subquery whole), and the rows found are written by rowid:
  // a match that rewrites every row of a large file reads each row once a piece, never once for each entry.
  const rewriteDecisions = yield* Drizzle.statement({
    Request: S.Struct({ org: OrganizationId, id: S.String, activity: S.String, entries: piece(DecisionEntry) }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDecision)
        .set({ decisionJson: sql`e.json` })
        .from(
          sql`(SELECT found.rowid AS at, json_extract(j.value, '$.json') AS json FROM json_each(${r.entries}) AS j
            CROSS JOIN ${importDecision} AS found ON found.organizationId = ${r.org} AND found.importId = ${r.id}
              AND found.rowId = json_extract(j.value, '$.rowId') LIMIT -1) AS e`
        )
        .where(
          and(
            sql`${importDecision}.rowid = e.at`,
            eq(importDecision.organizationId, r.org),
            thisMatch({ db, org: r.org, activity: r.activity })
          )
        )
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
          const reads = yield* putRead({ org, id: draft.id, write: activity, read })
          const rewrites = yield* decisionPieces(plan.rewrites)
          const answers = yield* batch([
            ...reads,
            matchedLine({ ...request, ...guardOf({ write: activity, read }) }),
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
      query((db) =>
        db
          .select({
            rows: sql`COUNT(DISTINCT ${importChange.rowNumber} || '.' || ${importChange.part})`,
            cells: sql`COUNT(*)`
          })
          .from(importChange)
          .innerJoin(
            importOutcome,
            and(
              eq(importOutcome.organizationId, importChange.organizationId),
              eq(importOutcome.importId, importChange.importId),
              eq(importOutcome.rowNumber, importChange.rowNumber),
              eq(importOutcome.part, importChange.part)
            )
          )
          .where(
            and(
              eq(importChange.organizationId, org),
              eq(importChange.importId, id),
              sql`${importChange.how} IN ('AppliedByRule', 'appliedByRule')`,
              sql`${importOutcome.outcome} IN ('Created', 'Updated')`,
              eq(
                importChange.batchId,
                sql`${db
                  .select({ id: importBatch.id })
                  .from(importBatch)
                  .where(and(eq(importBatch.organizationId, org), eq(importBatch.importId, id)))
                  .orderBy(desc(importBatch.confirmedAt), desc(importBatch.id))
                  .limit(1)}`
              )
            )
          )
      )
  })

  return { choices, matchColumn, createdRows, storedAmong, findFixed }
})
