/**
 * Taking a confirm back, the import's history and what a take-back would do now: a part of
 * `ImportStore.adapter.ts`, whose reads of what a take-back would do `TakeBackPreviewStore.adapter.ts` runs too, all in
 * one batch (`preview`). The one thing not to break: a take-back is the only statement that deletes from `item`
 * or puts a replaced item back, one atomic batch that acts only on the confirms it marked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import * as Span from "@beep/observability/Span"

import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { TakeBackState, changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { takeBackCounts as sumTakeBackHistory } from "@inventory/catalog-domain/Import/TakeBackHistory.rules"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import type { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { TookBack } from "@inventory/catalog-domain/Import/values/TookBack.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Scope as ImportScope, ImportStoreKit } from "../ImportStore.adapter.ts"
import { lineOf } from "./auditLine.ts"
import type { ImportReads } from "./importReads.ts"
import type { StorageFailure } from "./storage.ts"
import { storageRefused } from "./storage.ts"

/** The members that take a confirm back and read what confirms and take-backs did. */
export const takeBackOf = (deps: ImportStoreKit & Pick<ImportReads, "findBatches">) => {
  const { sql, batch, run, Scope, Ids, Count, TakeBackScope, findBatches } = deps

  // -- Taking a confirm back -----------------------------------------------------------------------------

  const ofTakeBack: {
    (takeBack: string): (org: string) => Statement.Fragment
    (org: string, takeBack: string): Statement.Fragment
  } = dual(
    2,
    (org: string, takeBack: string): Statement.Fragment =>
      sql`(SELECT id FROM importBatch WHERE organizationId = ${org} AND takeBackId = ${takeBack})`
  )
  // First: mark the confirms in force that were asked for. Every later statement acts only on the confirms this
  // take-back marked, so a second press, which marks none, writes nothing.
  const markConfirms = D1.statement({
    Request: TakeBackScope,
    Result: Ids,
    execute: (r) => sql`UPDATE importBatch SET takeBackId = ${r.takeBack}, takenBackById = ${r.actor},
          takenBackByName = ${r.name}, takenBackAt = ${r.at}
        WHERE organizationId = ${r.org} AND importId = ${r.id} AND takeBackId IS NULL
          AND id IN (SELECT value FROM json_each(${r.confirms}))
        RETURNING id`
  })
  // Then the stored items those confirms replaced go back to their copies, each only while it is still at the
  // revision the replace gave it: one someone edited, or a later import replaced again, is kept as it is. A pass
  // marks the copies it will use, then writes them; a second pass reaches an item two confirms of this take-back
  // replaced in turn, now back at the revision the earlier replace gave it.
  const flagRestorable = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importReplaced SET restored = 1
        WHERE organizationId = ${r.org} AND restored = 0 AND batchId IN ${ofTakeBack(r.org, r.takeBack)}
          AND EXISTS (SELECT 1 FROM item WHERE item.organizationId = ${r.org} AND item.id = importReplaced.itemId
            AND item.revision = importReplaced.revisionAfter)`
  })
  const restoreItems = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE item SET name = p.name, description = p.description, category = p.category,
          uom = p.uom, unitCost = p.unitCost, quantityOnHand = p.quantityOnHand, reorderPoint = p.reorderPoint,
          isActive = p.isActive, lotTracked = p.lotTracked, tags = p.tags, firstReceivedOn = p.firstReceivedOn,
          discontinuedOn = p.discontinuedOn, dimensions = p.dimensions, vendors = p.vendors, revision = p.revision,
          updatedById = p.updatedById, updatedBy = p.updatedBy, updatedAt = p.updatedAt
        FROM importReplaced AS p
        WHERE item.organizationId = ${r.org} AND p.organizationId = ${r.org} AND p.itemId = item.id
          AND p.restored = 1 AND item.revision = p.revisionAfter
          AND p.batchId IN ${ofTakeBack(r.org, r.takeBack)}`
  })
  // Counted once the items are put back and before any is removed: what this take-back removes (items still at
  // revision 1), restores (copies it used) and keeps (items it created, or replaced, that someone changed since).
  const countTakeBack = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importBatch SET
          removed = (SELECT COUNT(*) FROM item
            WHERE organizationId = ${r.org} AND batchId = importBatch.id AND revision = 1),
          restored = (SELECT COUNT(*) FROM importReplaced
            WHERE organizationId = ${r.org} AND batchId = importBatch.id AND restored = 1),
          kept = (SELECT COUNT(*) FROM item
            WHERE organizationId = ${r.org} AND batchId = importBatch.id AND revision > 1)
            + (SELECT COUNT(*) FROM importReplaced
              WHERE organizationId = ${r.org} AND batchId = importBatch.id AND restored = 0)
        WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack}`
  })
  const takenBackLine = D1.statement({
    Request: S.Struct({ ...TakeBackScope.fields, activity: S.String, fileName: S.String }),
    Result: NoRows,
    execute: (r) => {
      const removed = sql`(SELECT COALESCE(SUM(removed), 0) FROM importBatch
          WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack})`
      const kept = sql`(SELECT COALESCE(SUM(kept), 0) FROM importBatch
          WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack})`
      const restored = sql`(SELECT COALESCE(SUM(restored), 0) FROM importBatch
          WHERE organizationId = ${r.org} AND takeBackId = ${r.takeBack})`
      return sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
          SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Took back an import',
            ${r.fileName} || ': removed ' || ${removed} || CASE WHEN ${removed} = 1 THEN ' item' ELSE ' items' END
              || CASE WHEN ${restored} = 0 THEN ''
                WHEN ${restored} = 1 THEN ', restored 1 item it had replaced'
                ELSE ', restored ' || ${restored} || ' items it had replaced' END
              || CASE WHEN ${kept} = 0 THEN ''
                WHEN ${kept} = 1 THEN ', kept 1 that had changed since'
                ELSE ', kept ' || ${kept} || ' that had changed since' END,
            ${r.at}
          WHERE EXISTS ${ofTakeBack(r.org, r.takeBack)}`
    }
  })
  // The rows whose items go, while the items are still there to say which rows they are.
  const markOutcomes = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importOutcome SET outcome = 'takenBack', reason = '', decidedBy = NULL,
          decidedByName = NULL
        WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'created'
          AND EXISTS (SELECT 1 FROM item WHERE item.organizationId = ${r.org} AND item.importId = ${r.id}
            AND item.sourceRow = importOutcome.rowNumber AND item.sourcePart = importOutcome.part
            AND item.revision = 1 AND item.batchId IN ${ofTakeBack(r.org, r.takeBack)})`
  })
  // The rows whose replace was undone, from the copies this take-back used.
  const markReplacedOutcomes = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importOutcome SET outcome = 'takenBack', reason = '', decidedBy = NULL,
          decidedByName = NULL
        WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'updated'
          AND EXISTS (SELECT 1 FROM importReplaced p WHERE p.organizationId = ${r.org} AND p.importId = ${r.id}
            AND p.sourceRow = importOutcome.rowNumber AND p.sourcePart = importOutcome.part AND p.restored = 1
            AND p.batchId IN ${ofTakeBack(r.org, r.takeBack)})`
  })
  const removeItems = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`DELETE FROM item WHERE organizationId = ${r.org} AND revision = 1
        AND batchId IN ${ofTakeBack(r.org, r.takeBack)}`
  })
  // Taken back once nothing of it is in force; a confirm made in between (another tab) keeps it imported.
  const settleDraft = D1.statement({
    Request: TakeBackScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importDraft SET revision = revision + 1,
          status = CASE WHEN status = 'imported' AND NOT EXISTS (SELECT 1 FROM importBatch
            WHERE organizationId = ${r.org} AND importId = ${r.id} AND takeBackId IS NULL) THEN 'takenBack'
            ELSE status END
        WHERE organizationId = ${r.org} AND id = ${r.id} AND EXISTS ${ofTakeBack(r.org, r.takeBack)}`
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
        storageRefused({ step: "Imports.takeBack", during: "write" }),
        Span.before(asked),
        Span.after((done) => ({ "import.result": done.kind })),
        Effect.tap((done) =>
          Span.line(
            TookBack.guards.nothingInForce(done) ? "Take-back found nothing in force" : "Took back the import",
            {
              ...asked,
              "import.result": done.kind
            }
          )
        ),
        Span.outcome((done) => TookBack.guards.nothingInForce(done))
      )
    }
  )

  const takeBack = Effect.fn("Imports.takeBack")(
    function* (write: TakeBackWrite): Effect.fn.Return<TookBack, D1Error> {
      const audit = lineOf(write.audit)
      const confirms = write.confirms
      const scope = TakeBackScope.make(
        {
          org: audit.org,
          actor: audit.actor,
          name: audit.name,
          id: write.draft,
          takeBack: write.takeBack,
          confirms,
          at: audit.at
        },
        { disableChecks: true }
      )
      // One restore pass per confirm asked for (at most 10): enough for an item each of them replaced in turn.
      const passes = A.flatMap(A.range(1, Math.min(Math.max(confirms.length, 1), 10)), () => [
        flagRestorable(scope),
        restoreItems(scope)
      ])
      const [marked] = yield* batch([
        markConfirms(scope),
        ...passes,
        countTakeBack(scope),
        takenBackLine({ ...scope, activity: audit.id, fileName: write.fileName }),
        markOutcomes(scope),
        markReplacedOutcomes(scope),
        removeItems(scope),
        settleDraft(scope)
      ])
      return A.isReadonlyArrayNonEmpty(marked)
        ? TookBack.cases.tookBack.make({})
        : TookBack.cases.nothingInForce.make({})
    },
    takeBackSpan<never>
  )

  const history: ImportStoreShape["history"] = dual(
    2,
    Effect.fn("Imports.history")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<ImportEvent>, S.SchemaError | SqlError.SqlError> {
        const confirms = yield* findBatches(Scope.make({ org: organizationId, id: importId }, { disableChecks: true }))
        // One take-back can reverse several confirms of the import. It is one event, and its numbers are the sums
        // over every confirm it reversed, so "removed" is every item that take-back removed, not the last confirm's.
        const groups = A.groupBy(
          A.getSomes(A.map(confirms, (row) => O.map(row.takeBackId, (id) => ({ id, row })))),
          ({ id }) => id
        )
        const events = A.flatMap(confirms, (row): ReadonlyArray<ImportEvent> => {
          const group = O.flatMap(row.takeBackId, (id) => R.get(groups, id))
          return [
            ImportEvent.cases.Confirmed.make({
              batchId: row.id,
              by: row.confirmedByName,
              at: row.confirmedAt,
              created: row.created,
              updated: row.updated,
              already: row.already,
              notImported: row.notImported
            }),
            // A take-back stamps who and when in one statement: an event is said only when both are stored.
            ...(O.isNone(row.attribution) || O.isNone(group) || group.value[0].row !== row
              ? []
              : [
                  ImportEvent.cases.TakenBack.make({
                    batchId: row.id,
                    ...row.attribution.value,
                    ...sumTakeBackHistory(A.map(group.value, ({ row }) => row))
                  })
                ])
          ]
        })
        return A.sort(
          events,
          Order.mapInput(DateTime.Order, (event: ImportEvent) => event.at)
        )
      },
      storageRefused({ step: "Imports.history", during: "read" })
    )
  )

  // What a take-back would do now: four reads in one batch, so they describe the same moment.
  const inForce: {
    (id: string): (org: string) => Statement.Fragment
    (org: string, id: string): Statement.Fragment
  } = dual(
    2,
    (org: string, id: string): Statement.Fragment => sql`(SELECT id FROM importBatch
      WHERE organizationId = ${org} AND importId = ${id} AND takeBackId IS NULL)`
  )
  const confirmsInForce = D1.statement({
    Request: Scope,
    Result: S.Array(S.Struct({ id: ConfirmId })),
    execute: (r) => sql`SELECT id FROM importBatch WHERE organizationId = ${r.org} AND importId = ${r.id}
        AND takeBackId IS NULL ORDER BY confirmedAt, rowid`
  })
  const removableCount = D1.statement({
    Request: Scope,
    Result: Count,
    execute: (r) => sql`SELECT COUNT(*) AS n FROM item WHERE organizationId = ${r.org} AND importId = ${r.id}
        AND revision = 1 AND batchId IN ${inForce(r.org, r.id)}`
  })
  // A stored item a confirm in force replaced, still as the replace left it: a take-back puts it back.
  const restorableCount = D1.statement({
    Request: Scope,
    Result: Count,
    execute: (r) => sql`SELECT COUNT(*) AS n FROM importReplaced p
        JOIN item i ON i.organizationId = p.organizationId AND i.id = p.itemId
        WHERE p.organizationId = ${r.org} AND p.importId = ${r.id} AND p.batchId IN ${inForce(r.org, r.id)}
          AND i.revision = p.revisionAfter`
  })
  // Items the import created that changed since, and stored items it replaced that changed since the replace.
  // `kept`: those an earlier take-back kept; otherwise those a take-back now would keep.
  const changedCreated: {
    (kept: boolean): (r: ImportScope.Encoded) => Statement.Fragment
    (r: ImportScope.Encoded, kept: boolean): Statement.Fragment
  } = dual(
    2,
    (r: ImportScope.Encoded, kept: boolean): Statement.Fragment =>
      sql`FROM item
        WHERE organizationId = ${r.org} AND importId = ${r.id} AND revision > 1
          AND ${kept ? sql`batchId NOT IN ${inForce(r.org, r.id)}` : sql`batchId IN ${inForce(r.org, r.id)}`}`
  )
  const changedReplaced: {
    (kept: boolean): (r: ImportScope.Encoded) => Statement.Fragment
    (r: ImportScope.Encoded, kept: boolean): Statement.Fragment
  } = dual(
    2,
    (r: ImportScope.Encoded, kept: boolean): Statement.Fragment =>
      sql`FROM importReplaced p JOIN item i ON i.organizationId = p.organizationId AND i.id = p.itemId
        WHERE p.organizationId = ${r.org} AND p.importId = ${r.id}
          AND ${
            kept
              ? sql`p.restored = 0 AND p.batchId NOT IN ${inForce(r.org, r.id)}`
              : sql`i.revision <> p.revisionAfter AND p.batchId IN ${inForce(r.org, r.id)}`
          }`
  )
  const changedItems = (kept: boolean) =>
    D1.statement({
      Request: Scope,
      Result: S.Array(ChangedItem),
      execute: (r) => sql`SELECT sku, name, updatedBy AS changedBy, updatedAt AS changedAt ${changedCreated(r, kept)}
          UNION
          SELECT i.sku, i.name, i.updatedBy AS changedBy, i.updatedAt AS changedAt ${changedReplaced(r, kept)}
          ORDER BY changedAt DESC, sku`
    })
  const changedCounts = D1.statement({
    Request: Scope,
    Result: S.Array(TakeBackCounts),
    execute: (r) => sql`SELECT
        (SELECT COUNT(*) ${changedCreated(r, false)}) AS kept,
        (SELECT COUNT(*) ${changedReplaced(r, false)}) AS keptReplaced`
  })

  /** An item someone changed, as `changedItems` reads it: the fields `ChangedItem` is made of. */
  type ChangedRow = Pick<ChangedItem, "sku" | "name" | "changedBy" | "changedAt">
  /** The five reads `takeBackState` is made of, as one batch hands them back. */
  type StateRows = {
    readonly confirms: ReadonlyArray<{ readonly id: ConfirmId }>
    readonly removable: ReadonlyArray<{ readonly n: number }>
    readonly restorable: ReadonlyArray<{ readonly n: number }>
    readonly changed: ReadonlyArray<ChangedRow>
    readonly kept: ReadonlyArray<ChangedRow>
  }
  // What a take-back would do now, from the five reads of one batch: the confirms in force, the two counts, and the
  // changed and kept items, 20 of each by name.
  const stateOf = Effect.fnUntraced(function* (rows: StateRows): Effect.fn.Return<TakeBackState> {
    const named = (found: ReadonlyArray<ChangedRow>) =>
      A.map(A.take(found, changedItemsShown), (row) =>
        ChangedItem.make({
          sku: row.sku,
          name: row.name,
          changedBy: row.changedBy,
          changedAt: row.changedAt
        })
      )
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
        const scope = Scope.make({ org: organizationId, id: importId }, { disableChecks: true })
        const [confirms, removable, restorable, changed, kept] = yield* batch([
          confirmsInForce(scope),
          removableCount(scope),
          restorableCount(scope),
          changedItems(false)(scope),
          changedItems(true)(scope)
        ])
        return yield* stateOf({ confirms, removable, restorable, changed, kept })
      },
      storageRefused({ step: "Imports.takeBackState", during: "read" })
    )
  )

  const takeBackCounts: ImportStoreShape["takeBackCounts"] = dual(
    2,
    Effect.fn("Imports.takeBackCounts")(
      function* (importId: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackCounts, D1Error> {
        const scope = Scope.make({ org: organizationId, id: importId }, { disableChecks: true })
        const counts = yield* run(changedCounts(scope))
        return yield* O.match(A.head(counts), {
          onNone: () => Effect.die(Invariant.make({ message: "take-back counts returned no row" })),
          onSome: Effect.succeed
        })
      },
      storageRefused({ step: "Imports.takeBackCounts", during: "read" })
    )
  )

  // What `TakeBackPreview` reads: the state's five reads and the two counts, in one batch, so every number describes
  // the same moment. Each statement is the one `takeBackState` and `takeBackCounts` run.
  const preview: TakeBackPreviewStoreShape["preview"] = dual(
    2,
    Effect.fn("Imports.takeBackPreview")(
      function* (self: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackPreviewRead, D1Error> {
        const scope = Scope.make({ org: organizationId, id: self }, { disableChecks: true })
        const [confirms, removable, restorable, changed, kept, counts] = yield* batch([
          confirmsInForce(scope),
          removableCount(scope),
          restorableCount(scope),
          changedItems(false)(scope),
          changedItems(true)(scope),
          changedCounts(scope)
        ])
        const state = yield* stateOf({ confirms, removable, restorable, changed, kept })
        const split = yield* O.match(A.head(counts), {
          onNone: () => Effect.die(Invariant.make({ message: "take-back counts returned no row" })),
          onSome: Effect.succeed
        })
        return TakeBackPreviewRead.make({
          removable: state.removable,
          restorable: state.restorable,
          changed: state.changed,
          changedCount: state.changedCount,
          kept: state.kept,
          keptCount: state.keptCount,
          changedCreatedCount: split.kept,
          changedReplacedCount: split.keptReplaced
        })
      },
      storageRefused({ step: "Imports.takeBackPreview", during: "read" })
    )
  )

  return { takeBack, history, takeBackState, takeBackCounts, preview }
}
