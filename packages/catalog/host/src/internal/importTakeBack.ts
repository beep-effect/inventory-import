/**
 * Taking a confirm back, the import's history and what a take-back would do now: a part of
 * `ImportStore.adapter.ts`, whose reads of what a take-back would do `TakeBackPreviewStore.adapter.ts` runs too, all in
 * one batch (`preview`). The one thing not to break: a take-back is the only statement that deletes from `item`
 * or puts a replaced item back, one atomic batch that acts only on the confirms it names that are still in force, and
 * marks them last.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as SqlError from "effect/sql/SqlError"

import type { SQL, SQLWrapper } from "drizzle-orm"
import { and, desc, eq, exists, inArray, isNull, notExists, notInArray, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"
import * as Span from "@beep/observability/Span"

import { activity } from "@inventory/access-host/Activity.table"
import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { TakeBackState, changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { takeBackCounts as sumTakeBackHistory } from "@inventory/catalog-domain/Import/TakeBackHistory.rules"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import type { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatch } from "../ImportBatch.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importReplaced } from "../ImportReplaced.table.ts"
import { item } from "../Item.table.ts"
import { actingOperatorName, activityColumns } from "./auditLine.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import type { StorageFailure } from "./storage.ts"
import { storageRefused } from "./storage.ts"

// What a take-back's batch acts on: the confirms it names, as the JSON list its statements bind.
interface Named {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly confirms: string
}
// The confirms a take-back names that are still in force, as the condition over `importBatch`.
const standing = (input: Omit<Named, "db">): SQL | undefined =>
  and(
    eq(importBatch.organizationId, input.org),
    eq(importBatch.importId, input.id),
    isNull(importBatch.takeBackId),
    sql`${importBatch.id} IN (SELECT value FROM json_each(${input.confirms}))`
  )
// Those confirms, as a subquery.
const namedInForce = (input: Named) => input.db.select({ id: importBatch.id }).from(importBatch).where(standing(input))
// The confirms of an import still in force, as a subquery.
const inForce = (input: { readonly db: DrizzleBuilders; readonly org: string; readonly id: string }) =>
  input.db
    .select({ id: importBatch.id })
    .from(importBatch)
    .where(
      and(eq(importBatch.organizationId, input.org), eq(importBatch.importId, input.id), isNull(importBatch.takeBackId))
    )
// The sum of one count over the confirms a take-back names that are still in force.
const takenBackSum = (input: Named & { readonly count: SQL }): SQL =>
  sql`${input.db
    .select({ n: sql`COALESCE(SUM(${input.count}), 0)` })
    .from(importBatch)
    .where(standing(input))}`
// How many rows of a table match, as a value inside a statement.
const countOf = (input: {
  readonly db: DrizzleBuilders
  readonly from: typeof item | typeof importReplaced
  readonly where: SQL | undefined
}): SQL =>
  sql`${input.db
    .select({ n: sql`COUNT(*)` })
    .from(input.from)
    .where(input.where)}`
// An outcome row whose take-back undid it: it reads as taken back, with no reason and no decider.
const takenBackOutcome = {
  outcome: sql`'TakenBack'`,
  reason: sql`''`,
  reasonFormat: sql`NULL`,
  decidedBy: sql`NULL`,
  decidedByName: sql`NULL`
}
// The outcome rows of an import that read `outcome` and that the select `undone` finds a row for, marked as taken back.
const outcomesTakenBack = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly outcome: SQL
  readonly undone: SQLWrapper
}) =>
  input.db
    .update(importOutcome)
    .set(takenBackOutcome)
    .where(
      and(
        eq(importOutcome.organizationId, input.org),
        eq(importOutcome.importId, input.id),
        eq(importOutcome.outcome, input.outcome),
        exists(input.undone)
      )
    )
// Items the import created that changed since (`kept`: those an earlier take-back kept; otherwise those a take-back
// now would keep), as the condition over `item`.
const changedCreated = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly kept: boolean
}): SQL | undefined =>
  and(
    eq(item.organizationId, input.org),
    eq(item.importId, input.id),
    sql`${item.revision} > 1`,
    input.kept ? notInArray(item.batchId, inForce(input)) : inArray(item.batchId, inForce(input))
  )
// Stored items the import replaced that changed since the replace, as the condition over `importReplaced` joined to
// the item; `kept` as above.
const changedReplaced = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
  readonly kept: boolean
}): SQL | undefined =>
  and(
    eq(importReplaced.organizationId, input.org),
    eq(importReplaced.importId, input.id),
    ...(input.kept
      ? [eq(importReplaced.restored, sql`0`), notInArray(importReplaced.batchId, inForce(input))]
      : [sql`${item.revision} <> ${importReplaced.revisionAfter}`, inArray(importReplaced.batchId, inForce(input))])
  )
const replacedItem = and(eq(item.organizationId, importReplaced.organizationId), eq(item.id, importReplaced.itemId))

/**
 * The members that take a confirm back and read what confirms and take-backs did, their statements resolved once.
 *
 * @category constructors
 */
export const takeBackOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportReads, "findBatches">
): Effect.fn.Return<
  Pick<ImportStoreShape, "takeBack" | "history" | "takeBackState" | "takeBackCounts"> &
    Pick<TakeBackPreviewStoreShape, "preview">,
  never,
  Drizzle
> {
  const { batch, run, Scope, Ids, Count, TakeBackScope, findBatches } = deps

  // -- Taking a confirm back -----------------------------------------------------------------------------

  // First: which of the confirms asked for are in force. Every later statement acts only on those, and the last one
  // marks them. So a second press, and the same take-back written again after it landed, find none and write nothing:
  // the counts and the line stay as they were first written, and an item edited since is not put back a second time.
  // So does a take-back finished late on two reads at once, whichever of the two batches D1 runs second.
  const confirmsNamed = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: Ids,
    build: ({ request: r, db }) => namedInForce({ db, ...r })
  })
  // Then the stored items those confirms replaced go back to their copies, each only while it is still at the
  // revision the replace gave it: one someone edited, or a later import replaced again, is kept as it is. A pass
  // marks the copies it will use, then writes them; a second pass reaches an item two confirms of this take-back
  // replaced in turn, now back at the revision the earlier replace gave it.
  const flagRestorable = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importReplaced)
        .set({ restored: sql`1` })
        .where(
          and(
            eq(importReplaced.organizationId, r.org),
            eq(importReplaced.restored, sql`0`),
            inArray(importReplaced.batchId, namedInForce({ db, ...r })),
            exists(
              db
                .select({ one: sql`1` })
                .from(item)
                .where(
                  and(
                    eq(item.organizationId, r.org),
                    eq(item.id, importReplaced.itemId),
                    eq(item.revision, importReplaced.revisionAfter)
                  )
                )
            )
          )
        )
  })
  const restoreItems = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(item)
        .set({
          name: sql`${importReplaced.name}`,
          description: sql`${importReplaced.description}`,
          category: sql`${importReplaced.category}`,
          uom: sql`${importReplaced.uom}`,
          unitCost: sql`${importReplaced.unitCost}`,
          quantityOnHand: sql`${importReplaced.quantityOnHand}`,
          reorderPoint: sql`${importReplaced.reorderPoint}`,
          isActive: sql`${importReplaced.isActive}`,
          lotTracked: sql`${importReplaced.lotTracked}`,
          tags: sql`${importReplaced.tags}`,
          firstReceivedOn: sql`${importReplaced.firstReceivedOn}`,
          discontinuedOn: sql`${importReplaced.discontinuedOn}`,
          dimensions: sql`${importReplaced.dimensions}`,
          vendors: sql`${importReplaced.vendors}`,
          revision: sql`${importReplaced.revision}`,
          updatedById: sql`${importReplaced.updatedById}`,
          updatedBy: sql`${importReplaced.updatedBy}`,
          updatedAt: sql`${importReplaced.updatedAt}`
        })
        .from(importReplaced)
        .where(
          and(
            eq(item.organizationId, r.org),
            eq(importReplaced.organizationId, r.org),
            eq(importReplaced.itemId, item.id),
            eq(importReplaced.restored, sql`1`),
            eq(item.revision, importReplaced.revisionAfter),
            inArray(importReplaced.batchId, namedInForce({ db, ...r }))
          )
        )
  })
  // Counted once the items are put back and before any is removed: what this take-back removes (items still at
  // revision 1), restores (copies it used) and keeps (items it created, or replaced, that someone changed since).
  const countTakeBack = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) => {
      const items = (revision: SQL) =>
        countOf({
          db,
          from: item,
          where: and(eq(item.organizationId, r.org), eq(item.batchId, importBatch.id), revision)
        })
      const copies = (restored: SQL) =>
        countOf({
          db,
          from: importReplaced,
          where: and(
            eq(importReplaced.organizationId, r.org),
            eq(importReplaced.batchId, importBatch.id),
            eq(importReplaced.restored, restored)
          )
        })
      return db
        .update(importBatch)
        .set({
          removed: items(sql`${item.revision} = 1`),
          restored: copies(sql`1`),
          kept: sql`${items(sql`${item.revision} > 1`)} + ${copies(sql`0`)}`
        })
        .where(standing(r))
    }
  })
  const takenBackLine = yield* Drizzle.statement({
    Request: S.Struct({
      ...TakeBackScope.fields,
      activity: S.String,
      fileName: S.String,
      operator: S.OptionFromNullOr(S.String)
    }),
    Result: NoRows,
    build: ({ request: r, db }) => {
      const sum = (count: SQL) => takenBackSum({ db, ...r, count })
      // A take-back the server finished late is said as one: the fact's tag is the stored action.
      const tag = sql`CASE WHEN ${r.late} = 1 THEN 'FinishedTakeBack' ELSE 'TookBack' END`
      return db.insert(activity).select(
        db
          .select(
            activityColumns(r, {
              action: sql`${tag}`.as("action"),
              detail: sql`''`.as("detail"),
              fact: sql`json_object('_tag', ${tag}, 'fileName', ${r.fileName}, 'removed', ${sum(sql`${importBatch.removed}`)},
              'restored', ${sum(sql`${importBatch.restored}`)}, 'kept', ${sum(sql`${importBatch.kept}`)})`.as("fact")
            })
          )
          .from(sql`(SELECT 1)`)
          .where(exists(namedInForce({ db, ...r })))
      )
    }
  })
  // The rows whose items go, while the items are still there to say which rows they are.
  const markOutcomes = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      outcomesTakenBack({
        db,
        org: r.org,
        id: r.id,
        outcome: sql`'Created'`,
        undone: db
          .select({ one: sql`1` })
          .from(item)
          .where(
            and(
              eq(item.organizationId, r.org),
              eq(item.importId, r.id),
              eq(item.sourceRow, importOutcome.rowNumber),
              eq(item.sourcePart, importOutcome.part),
              eq(item.revision, sql`1`),
              inArray(item.batchId, namedInForce({ db, ...r }))
            )
          )
      })
  })
  // The rows whose replace was undone, from the copies this take-back used.
  const markReplacedOutcomes = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      outcomesTakenBack({
        db,
        org: r.org,
        id: r.id,
        outcome: sql`'Updated'`,
        undone: db
          .select({ one: sql`1` })
          .from(importReplaced)
          .where(
            and(
              eq(importReplaced.organizationId, r.org),
              eq(importReplaced.importId, r.id),
              eq(importReplaced.sourceRow, importOutcome.rowNumber),
              eq(importReplaced.sourcePart, importOutcome.part),
              eq(importReplaced.restored, sql`1`),
              inArray(importReplaced.batchId, namedInForce({ db, ...r }))
            )
          )
      })
  })
  const removeItems = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .delete(item)
        .where(
          and(
            eq(item.organizationId, r.org),
            eq(item.revision, sql`1`),
            inArray(item.batchId, namedInForce({ db, ...r }))
          )
        )
  })
  // Taken back when no other confirm of it is in force; one made in between (another tab) keeps it imported.
  const settleDraft = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({
          revision: sql`${importDraft.revision} + 1`,
          status: sql`CASE WHEN ${importDraft.status} = 'Imported' AND ${notExists(
            db
              .select({ id: importBatch.id })
              .from(importBatch)
              .where(
                and(
                  eq(importBatch.organizationId, r.org),
                  eq(importBatch.importId, r.id),
                  isNull(importBatch.takeBackId),
                  sql`${importBatch.id} NOT IN (SELECT value FROM json_each(${r.confirms}))`
                )
              )
          )} THEN 'TakenBack' ELSE ${importDraft.status} END`
        })
        .where(and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id), exists(namedInForce({ db, ...r }))))
  })
  // Last: mark the confirms, which takes them out of force for every take-back after this one.
  const markConfirms = yield* Drizzle.statement({
    Request: TakeBackScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(importBatch)
        .set({
          takeBackId: r.takeBack,
          takenBackById: r.actor,
          takenBackByName: r.name,
          takenBackAt: r.at,
          takenBackLate: r.late
        })
        .where(standing(r))
  })

  // What the span says: the import, how many confirms were asked for, how it ended, and `refused` when none of them
  // was in force any more. Never the file's name. The same is logged once, as one Info line.
  const takeBackSpan: {
    (
      write: TakeBackWrite
    ): <R>(effect: Effect.Effect<TookBack, StorageFailure, R>) => Effect.Effect<TookBack, StorageUnavailable, R>
    <R>(
      effect: Effect.Effect<TookBack, StorageFailure, R>,
      write: TakeBackWrite
    ): Effect.Effect<TookBack, StorageUnavailable, R>
  } = dual(
    2,
    <R>(
      effect: Effect.Effect<TookBack, StorageFailure, R>,
      write: TakeBackWrite
    ): Effect.Effect<TookBack, StorageUnavailable, R> => {
      const asked = { "import.id": write.draft, "import.take_back.confirms": write.confirms.length } as const
      return effect.pipe(
        storageRefused({ step: "Imports.takeBack", during: "Write" }),
        Span.before(asked),
        Span.after((done) => ({ "import.result": done.kind })),
        Effect.tap((done) =>
          Span.line(
            TookBack.guards.NothingInForce(done) ? "Take-back found nothing in force" : "Took back the import",
            {
              ...asked,
              "import.result": done.kind
            }
          )
        ),
        Span.outcome((done) => TookBack.guards.NothingInForce(done))
      )
    }
  )

  const takeBack = Effect.fn("Imports.takeBack")(
    function* (write: TakeBackWrite): Effect.fn.Return<TookBack, D1Error> {
      const audit = write.audit
      const confirms = write.confirms
      const scope = TakeBackScope.make({
        org: audit.organizationId,
        actor: audit.actorId,
        name: audit.actorName,
        id: write.draft,
        takeBack: write.takeBack,
        confirms,
        at: audit.createdAt,
        late: write.finishedLate
      })
      // Each confirm can replace an item once. Walk the full chain in the same atomic batch.
      const passes = A.flatMap(confirms, () => [flagRestorable(scope), restoreItems(scope)])
      const operator = yield* actingOperatorName
      const [named] = yield* batch([
        confirmsNamed(scope),
        ...passes,
        countTakeBack(scope),
        // The take-back's line, where it is kept with the write; where the model recorded the take-back, its
        // `ImportBatches` keeps it, and none is written here.
        ...(LineKept.is.WithTheWrite(write.line)
          ? [takenBackLine(Struct.assign(scope, { activity: audit.id, fileName: write.fileName, operator }))]
          : []),
        markOutcomes(scope),
        markReplacedOutcomes(scope),
        removeItems(scope),
        settleDraft(scope),
        markConfirms(scope)
      ])
      return A.isReadonlyArrayNonEmpty(named)
        ? TookBack.cases.TookBack.make({})
        : TookBack.cases.NothingInForce.make({})
    },
    takeBackSpan<never>
  )

  const history: ImportStoreShape["history"] = dual(
    2,
    Effect.fn("Imports.history")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<ImportEvent>, S.SchemaError | SqlError.SqlError | D1Error> {
        const confirms = yield* findBatches(Scope.make({ org: organizationId, id: importId }))
        // One take-back can reverse several confirms of the import. It is one event, and its numbers are the sums
        // over every confirm it reversed, so "removed" is every item that take-back removed, not the last confirm's.
        const groups = A.groupBy(
          A.filterMap(
            confirms,
            Filter.fromPredicateOption((row) => O.map(row.takeBackId, (id) => ({ id, row })))
          ),
          ({ id }) => id
        )
        const events = A.flatMap(confirms, (row): ReadonlyArray<ImportEvent> => {
          const group = O.flatMap(row.takeBackId, (id) => R.get(groups, id))
          return [
            row.confirmed,
            // A take-back stamps who and when in one statement: an event is said only when both are stored.
            ...(O.isNone(row.attribution) || O.isNone(group) || group.value[0].row !== row
              ? []
              : [
                  ImportEvent.cases.TakenBack.make({
                    batchId: row.id,
                    ...row.attribution.value,
                    ...sumTakeBackHistory(A.map(group.value, ({ row }) => row)),
                    // One take-back stamps the flag on every confirm it marks: its first confirm's says it.
                    finishedLate: row.takenBackLate
                  })
                ])
          ]
        })
        return A.sort(
          events,
          Order.mapInput(DateTime.Order, (event: ImportEvent) => event.at)
        )
      },
      storageRefused({ step: "Imports.history", during: "Read" })
    )
  )

  // What a take-back would do now: four reads in one batch, so they describe the same moment.
  const confirmsInForce = yield* Drizzle.statement({
    Request: Scope,
    Result: S.Array(S.Struct({ id: ConfirmId })),
    build: ({ request: r, db }) => inForce({ db, org: r.org, id: r.id }).orderBy(importBatch.confirmedAt, sql`rowid`)
  })
  const removableCount = yield* Drizzle.statement({
    Request: Scope,
    Result: Count,
    build: ({ request: r, db }) =>
      db
        .select({ n: sql`COUNT(*)`.as("n") })
        .from(item)
        .where(
          and(
            eq(item.organizationId, r.org),
            eq(item.importId, r.id),
            eq(item.revision, sql`1`),
            inArray(item.batchId, inForce({ db, org: r.org, id: r.id }))
          )
        )
  })
  // A stored item a confirm in force replaced, still as the replace left it: a take-back puts it back.
  const restorableCount = yield* Drizzle.statement({
    Request: Scope,
    Result: Count,
    build: ({ request: r, db }) =>
      db
        .select({ n: sql`COUNT(*)`.as("n") })
        .from(importReplaced)
        .innerJoin(item, replacedItem)
        .where(
          and(
            eq(importReplaced.organizationId, r.org),
            eq(importReplaced.importId, r.id),
            inArray(importReplaced.batchId, inForce({ db, org: r.org, id: r.id })),
            eq(item.revision, importReplaced.revisionAfter)
          )
        )
  })
  const changedFields = {
    sku: item.sku,
    name: item.name,
    changedBy: sql`${item.updatedBy}`.as("changedBy"),
    changedAt: sql`${item.updatedAt}`.as("changedAt")
  }
  const changedItemsOf = (kept: boolean) =>
    Drizzle.statement({
      Request: Scope,
      Result: S.Array(ChangedItem),
      build: ({ request: r, db }) =>
        db
          .select(changedFields)
          .from(item)
          .where(changedCreated({ db, org: r.org, id: r.id, kept }))
          .union(
            db
              .select(changedFields)
              .from(importReplaced)
              .innerJoin(item, replacedItem)
              .where(changedReplaced({ db, org: r.org, id: r.id, kept }))
          )
          .orderBy(desc(sql`changedAt`), sql`sku`)
    })
  const changedItems = yield* changedItemsOf(false)
  const keptItems = yield* changedItemsOf(true)
  const changedCounts = yield* Drizzle.statement({
    Request: Scope,
    Result: S.Array(TakeBackCounts),
    build: ({ request: r, db }) =>
      db
        .select({
          kept: countOf({ db, from: item, where: changedCreated({ db, org: r.org, id: r.id, kept: false }) }).as(
            "kept"
          ),
          keptReplaced: sql`${db
            .select({ n: sql`COUNT(*)` })
            .from(importReplaced)
            .innerJoin(item, replacedItem)
            .where(changedReplaced({ db, org: r.org, id: r.id, kept: false }))}`.as("keptReplaced")
        })
        .from(sql`(SELECT 1)`)
  })

  /** The five reads `takeBackState` is made of, as one batch hands them back. */
  type StateRows = {
    readonly confirms: ReadonlyArray<{ readonly id: ConfirmId }>
    readonly removable: ReadonlyArray<{ readonly n: number }>
    readonly restorable: ReadonlyArray<{ readonly n: number }>
    readonly changed: ReadonlyArray<ChangedItem>
    readonly kept: ReadonlyArray<ChangedItem>
  }
  // What a take-back would do now, from the five reads of one batch: the confirms in force, the two counts, and the
  // changed and kept items, 20 of each by name.
  const stateOf = Effect.fnUntraced(function* (rows: StateRows): Effect.fn.Return<TakeBackState> {
    const named = A.take(changedItemsShown)
    return TakeBackState.make({
      confirms: A.map(rows.confirms, (row) => row.id),
      removable: yield* O.match(A.head(rows.removable), {
        onNone: () => Effect.die(Invariant.make({ message: "removable count returned no row" })),
        onSome: (row) => Effect.succeed(row.n)
      }),
      restorable: yield* O.match(A.head(rows.restorable), {
        onNone: () => Effect.die(Invariant.make({ message: "restorable count returned no row" })),
        onSome: (row) => Effect.succeed(row.n)
      }),
      changed: named(rows.changed),
      changedCount: rows.changed.length,
      kept: named(rows.kept),
      keptCount: rows.kept.length
    })
  })

  const takeBackState: ImportStoreShape["takeBackState"] = dual(
    2,
    Effect.fn("Imports.takeBackState")(
      function* (importId: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackState, D1Error> {
        const scope = Scope.make({ org: organizationId, id: importId })
        const [confirms, removable, restorable, changed, kept] = yield* batch([
          confirmsInForce(scope),
          removableCount(scope),
          restorableCount(scope),
          changedItems(scope),
          keptItems(scope)
        ])
        return yield* stateOf({ confirms, removable, restorable, changed, kept })
      },
      storageRefused({ step: "Imports.takeBackState", during: "Read" })
    )
  )

  const takeBackCounts: ImportStoreShape["takeBackCounts"] = dual(
    2,
    Effect.fn("Imports.takeBackCounts")(
      function* (importId: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackCounts, D1Error> {
        const scope = Scope.make({ org: organizationId, id: importId })
        const counts = yield* run(changedCounts(scope))
        return yield* O.match(A.head(counts), {
          onNone: () => Effect.die(Invariant.make({ message: "take-back counts returned no row" })),
          onSome: Effect.succeed
        })
      },
      storageRefused({ step: "Imports.takeBackCounts", during: "Read" })
    )
  )

  // What `TakeBackPreview` reads: the state's five reads and the two counts, in one batch, so every number describes
  // the same moment. Each statement is the one `takeBackState` and `takeBackCounts` run.
  const preview: TakeBackPreviewStoreShape["preview"] = dual(
    2,
    Effect.fn("Imports.takeBackPreview")(
      function* (self: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackPreviewRead, D1Error> {
        const scope = Scope.make({ org: organizationId, id: self })
        const [confirms, removable, restorable, changed, kept, counts] = yield* batch([
          confirmsInForce(scope),
          removableCount(scope),
          restorableCount(scope),
          changedItems(scope),
          keptItems(scope),
          changedCounts(scope)
        ])
        const state = yield* stateOf({ confirms, removable, restorable, changed, kept })
        const split = yield* O.match(A.head(counts), {
          onNone: () => Effect.die(Invariant.make({ message: "take-back counts returned no row" })),
          onSome: Effect.succeed
        })
        return TakeBackPreviewRead.fromState({ state, counts: split })
      },
      storageRefused({ step: "Imports.takeBackPreview", during: "Read" })
    )
  )

  return { takeBack, history, takeBackState, takeBackCounts, preview }
})
