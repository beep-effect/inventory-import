/**
 * The confirm: a part of `ImportStore.adapter.ts`. The one thing not to break: it is the only statement that adds to
 * `item`, one atomic batch whose every statement checks that this confirm's own row was written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import * as Span from "@beep/observability/Span"

import { CatalogStamp } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import type { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { plannedChanges } from "./changeInsert.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportLists } from "./importLists.ts"
import { ItemInsert, ItemsPiece, OutcomeInsert, outcomeInsertOf } from "./importRows.ts"
import { piece } from "./pieces.ts"
import type { StorageFailure } from "./storage.ts"
import { storageRefused } from "./storage.ts"

/**
 * The member that writes a confirm.
 *
 * @category constructors
 */
export const confirmOf = (
  deps: ImportStoreKit & Pick<ImportLists, "dropLists" | "guardOf" | "putRead" | "itemsAsRead" | "openRevision">
) => {
  const {
    sql,
    batch,
    run,
    Ids,
    DecisionEntry,
    ChangeInsert,
    ItemsGuard,
    CommitScope,
    Scope,
    textPieces,
    itemPieces,
    outcomePieces,
    changePieces,
    decisionPieces,
    dropLists,
    guardOf,
    putRead,
    itemsAsRead,
    openRevision
  } = deps

  // -- The confirm ---------------------------------------------------------------------------------------

  // The confirm's own row is written first, and only while the import is open at the revision the confirm was
  // made on; the import is closed after any unsaved decision changes are applied. Every statement after them checks that this confirm's row exists, so a
  // second confirm (a double click, a retry, another tab) finds the import closed, and a confirm made on a draft
  // somebody has changed since finds another revision, and a confirm whose judgement read stored items that changed
  // since finds them otherwise: each writes no row of its own, and so nothing at all.
  const insertBatch = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, stamp: CatalogStamp, expected: S.Int, ...ItemsGuard.fields }),
    Result: Ids,
    execute: (r) => sql`INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName,
          confirmedAt, locale, catalogHash)
        SELECT ${r.batch}, ${r.org}, ${r.id}, ${r.actor}, ${r.name}, ${r.at}, ${r.stamp.locale}, ${r.stamp.catalogHash}
        WHERE EXISTS (SELECT 1 FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id}
          AND status = 'Open' AND revision = ${r.expected})
          AND ${itemsAsRead(r.org, r.id, r)}
        RETURNING id`
  })
  const thisConfirm: {
    (batchId: string): (org: string) => Statement.Fragment
    (org: string, batchId: string): Statement.Fragment
  } = dual(
    2,
    (org: string, batchId: string): Statement.Fragment =>
      sql`EXISTS (SELECT 1 FROM importBatch WHERE organizationId = ${org} AND id = ${batchId})`
  )
  const closeDraft = D1.statement({
    Request: CommitScope,
    Result: Ids,
    // One revision on: a confirmed import is never taken for the open one of the same revision. What its matches
    // took back is let go: there is nothing left to name, and from this revision on it is kept again.
    execute: (r) => sql`UPDATE importDraft SET status = 'Imported', revision = revision + 1,
          importedBy = ${r.name}, importedAt = ${r.at}, takenBackJson = '[]', takenBackFrom = revision + 1
        WHERE organizationId = ${r.org} AND id = ${r.id} AND status = 'Open' AND ${thisConfirm(r.org, r.batch)}
        RETURNING id`
  })
  // The confirming person's own decisions not saved yet, under their name, in the confirm's own write: after the
  // confirm's row, so only the confirm that won writes them, and before the close.
  const saveAtConfirm = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, entries: piece(DecisionEntry) }),
    Result: NoRows,
    // Saved at the revision the confirm moves the draft to when it closes it, after this.
    // Each row it names was last saved by the confirming person, on the revision the draft is at before the close,
    // changed or not; a changed one is theirs too.
    execute: (r) => sql`INSERT INTO importDecision (importId, organizationId, rowId, decisionJson, decidedById,
          decidedByName, updatedAt, savedRevision, lastSavedById, lastSavedRevision)
        SELECT ${r.id}, ${r.org}, json_extract(value, '$.rowId'), json_extract(value, '$.json'), ${r.actor}, ${r.name},
          ${r.at}, (SELECT d.revision + 1 FROM importDraft d WHERE d.organizationId = ${r.org} AND d.id = ${r.id}),
          ${r.actor}, (SELECT d.revision FROM importDraft d WHERE d.organizationId = ${r.org} AND d.id = ${r.id})
        FROM json_each(${r.entries}) WHERE ${thisConfirm(r.org, r.batch)}
        ON CONFLICT (organizationId, importId, rowId) DO UPDATE SET
          decidedById = CASE WHEN importDecision.decisionJson IS NOT excluded.decisionJson THEN excluded.decidedById
            ELSE importDecision.decidedById END,
          decidedByName = CASE WHEN importDecision.decisionJson IS NOT excluded.decisionJson THEN excluded.decidedByName
            ELSE importDecision.decidedByName END,
          updatedAt = CASE WHEN importDecision.decisionJson IS NOT excluded.decisionJson THEN excluded.updatedAt
            ELSE importDecision.updatedAt END,
          savedRevision = CASE WHEN importDecision.decisionJson IS NOT excluded.decisionJson THEN excluded.savedRevision
            ELSE importDecision.savedRevision END,
          decisionJson = excluded.decisionJson, lastSavedById = excluded.lastSavedById,
          lastSavedRevision = excluded.lastSavedRevision`
  })
  const clearAtConfirm = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, rowIds: piece(S.String) }),
    Result: NoRows,
    execute: (r) => sql`DELETE FROM importDecision WHERE organizationId = ${r.org} AND importId = ${r.id}
        AND rowId IN (SELECT value FROM json_each(${r.rowIds})) AND ${thisConfirm(r.org, r.batch)}`
  })
  // One statement per 500 rows, the rows as one JSON value read with json_each: a handful of bound values a
  // statement however many rows it writes. A stored code is left as it is (ON CONFLICT DO NOTHING).
  const insertItems = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO item (id, organizationId, sku, skuKey, name, description, category, uom,
          unitCost, quantityOnHand, reorderPoint, isActive, lotTracked, tags, firstReceivedOn, discontinuedOn,
          dimensions, vendors, importId, batchId, sourceRow, sourcePart, createdById, createdBy, createdAt)
        SELECT json_extract(value, '$.id'), ${r.org}, json_extract(value, '$.sku'), json_extract(value, '$.skuKey'),
          json_extract(value, '$.name'), json_extract(value, '$.description'), json_extract(value, '$.category'),
          json_extract(value, '$.uom'), json_extract(value, '$.unitCost'), json_extract(value, '$.quantityOnHand'),
          json_extract(value, '$.reorderPoint'), json_extract(value, '$.isActive'),
          json_extract(value, '$.lotTracked'), json_extract(value, '$.tags'),
          json_extract(value, '$.firstReceivedOn'), json_extract(value, '$.discontinuedOn'),
          json_extract(value, '$.dimensions'), json_extract(value, '$.vendors'), ${r.id},
          ${r.batch}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'), ${r.actor}, ${r.name}, ${r.at}
        FROM json_each(${r.items}) WHERE ${thisConfirm(r.org, r.batch)}
        ON CONFLICT (organizationId, skuKey) DO NOTHING`
  })
  // Before a replace, in the same batch: the stored item as it is, so a take-back of this confirm can put it back.
  // revisionAfter is the revision the replace below gives it; one copy per item, however many rows name it. CROSS JOIN
  // keeps the order written: each row of the piece finds its item by the SKU's index. Left to choose, SQLite reads every
  // item of the organization and scans the piece for each, which at 50,000 items takes minutes.
  const keepReplaced = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importReplaced (organizationId, importId, batchId, itemId, sourceRow,
          sourcePart, name, description, category, uom, unitCost, quantityOnHand, reorderPoint, isActive, lotTracked,
          tags, firstReceivedOn, discontinuedOn, dimensions, vendors, revision, updatedById, updatedBy, updatedAt,
          revisionAfter)
        SELECT ${r.org}, ${r.id}, ${r.batch}, i.id, json_extract(j.value, '$.rowNumber'),
          json_extract(j.value, '$.part'), i.name, i.description, i.category, i.uom, i.unitCost, i.quantityOnHand,
          i.reorderPoint, i.isActive, i.lotTracked, i.tags, i.firstReceivedOn, i.discontinuedOn, i.dimensions,
          i.vendors, i.revision, i.updatedById, i.updatedBy, i.updatedAt, i.revision + 1
        FROM json_each(${r.items}) AS j
        CROSS JOIN item i ON i.organizationId = ${r.org} AND i.skuKey = json_extract(j.value, '$.skuKey')
        WHERE ${thisConfirm(r.org, r.batch)}
        ON CONFLICT (organizationId, batchId, itemId) DO NOTHING`
  })
  // A stored item the person chose to replace with the file's row: every value but its SKU and its origin is
  // written over, and its revision goes up, so the import that created it can no longer take it back. Found as the copy
  // above finds it (LIMIT -1 keeps the subquery whole), then written by its rowid.
  const replaceItems = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    execute: (r) => sql`UPDATE item SET name = json_extract(e.value, '$.name'),
          description = json_extract(e.value, '$.description'), category = json_extract(e.value, '$.category'),
          uom = json_extract(e.value, '$.uom'), unitCost = json_extract(e.value, '$.unitCost'),
          quantityOnHand = json_extract(e.value, '$.quantityOnHand'),
          reorderPoint = json_extract(e.value, '$.reorderPoint'),
          isActive = json_extract(e.value, '$.isActive'),
          lotTracked = json_extract(e.value, '$.lotTracked'), tags = json_extract(e.value, '$.tags'),
          firstReceivedOn = json_extract(e.value, '$.firstReceivedOn'),
          discontinuedOn = json_extract(e.value, '$.discontinuedOn'),
          dimensions = json_extract(e.value, '$.dimensions'), vendors = json_extract(e.value, '$.vendors'),
          revision = item.revision + 1, updatedById = ${r.actor}, updatedBy = ${r.name}, updatedAt = ${r.at}
        FROM (SELECT found.rowid AS at, j.value AS value FROM json_each(${r.items}) AS j
          CROSS JOIN item AS found ON found.organizationId = ${r.org} AND found.skuKey = json_extract(j.value, '$.skuKey')
          LIMIT -1) AS e
        WHERE item.rowid = e.at AND item.organizationId = ${r.org} AND ${thisConfirm(r.org, r.batch)}`
  })
  // A row counts as created only if its item is really there: a ready row whose code someone else stored in the
  // meantime is reported as already there, never as created. A row an earlier confirm created is created still.
  const landed: {
    (id: string): (org: string) => Statement.Fragment
    (org: string, id: string): Statement.Fragment
  } = dual(
    2,
    (org: string, id: string): Statement.Fragment => sql`EXISTS (SELECT 1 FROM item r WHERE r.organizationId = ${org}
      AND r.importId = ${id} AND r.sourceRow = json_extract(value, '$.rowNumber')
      AND r.sourcePart = json_extract(value, '$.part'))`
  )
  const insertOutcomes = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, outcomes: piece(OutcomeInsert) }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importOutcome (importId, organizationId, rowNumber, part, sku, name, outcome,
          reason, reasonFormat, decidedBy, decidedByName)
        SELECT ${r.id}, ${r.org}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'),
          json_extract(value, '$.sku'),
          json_extract(value, '$.name'),
          CASE WHEN json_extract(value, '$.status') = 'Update' THEN 'Updated'
            WHEN ${landed(r.org, r.id)} THEN 'Created'
            WHEN json_extract(value, '$.status') = 'Ready' THEN 'Already'
            ELSE json_extract(value, '$.status') END,
          CASE WHEN json_extract(value, '$.status') = 'Update' OR ${landed(r.org, r.id)} THEN ''
            WHEN json_extract(value, '$.status') = 'Ready'
              THEN json_object('_tag', 'AlreadyStoredAtWrite')
            ELSE json_extract(value, '$.reason') END,
          CASE WHEN json_extract(value, '$.status') = 'Update' OR ${landed(r.org, r.id)} THEN NULL
            WHEN json_extract(value, '$.status') = 'Ready' OR json_type(value, '$.reason') = 'object' THEN 'Case'
            ELSE NULL END,
          CASE WHEN json_extract(value, '$.status') = 'Update' OR ${landed(r.org, r.id)} THEN NULL
            ELSE json_extract(value, '$.decidedBy') END,
          CASE WHEN json_extract(value, '$.status') = 'Update' OR ${landed(r.org, r.id)} THEN NULL
            ELSE json_extract(value, '$.decidedByName') END
        FROM json_each(${r.outcomes}) WHERE ${thisConfirm(r.org, r.batch)}
        ON CONFLICT (organizationId, importId, rowNumber, part) DO UPDATE SET sku = excluded.sku, name = excluded.name,
          outcome = excluded.outcome, reason = excluded.reason, reasonFormat = excluded.reasonFormat, decidedBy = excluded.decidedBy,
          decidedByName = excluded.decidedByName`
  })
  // A changed value is recorded only for a row this confirm created or replaced, and only once.
  const insertChanges = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, changes: piece(ChangeInsert) }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO importChange (importId, batchId, organizationId, rowNumber, part, sku, field,
          fromValue, toValue, source, decidedBy, decidedByName, how, basis, basisFormat, confidence, createdAt)
        SELECT ${r.id}, ${r.batch}, ${r.org}, json_extract(value, '$.rowNumber'), json_extract(value, '$.part'),
          json_extract(value, '$.sku'),
          json_extract(value, '$.field'), json_extract(value, '$.from'), json_extract(value, '$.to'),
          json_extract(value, '$.source'), json_extract(value, '$.decidedBy'),
          json_extract(value, '$.decidedByName'), json_extract(value, '$.how'), json_extract(value, '$.basis'), 'Case',
          json_extract(value, '$.confidence'), ${r.at}
        FROM json_each(${r.changes})
        WHERE ${thisConfirm(r.org, r.batch)} AND (json_extract(value, '$.status') = 'Update'
          OR EXISTS (SELECT 1 FROM item WHERE item.organizationId = ${r.org}
            AND item.batchId = ${r.batch} AND item.sourceRow = json_extract(value, '$.rowNumber')
            AND item.sourcePart = json_extract(value, '$.part')))
        ON CONFLICT (organizationId, batchId, rowNumber, part, field) DO NOTHING`
  })
  // What the confirm did, counted from the rows it stored above, in the same batch.
  const countBatch = D1.statement({
    Request: CommitScope,
    Result: NoRows,
    execute: (r) => sql`UPDATE importBatch SET
          created = (SELECT COUNT(*) FROM item WHERE organizationId = ${r.org} AND batchId = ${r.batch}),
          updated = (SELECT COUNT(*) FROM importOutcome
            WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'Updated'),
          already = (SELECT COUNT(*) FROM importOutcome
            WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'Already'),
          notImported = (SELECT COUNT(*) FROM importOutcome
            WHERE organizationId = ${r.org} AND importId = ${r.id} AND outcome = 'NotImported')
        WHERE organizationId = ${r.org} AND id = ${r.batch}`
  })
  const importedLine = D1.statement({
    Request: S.Struct({ ...CommitScope.fields, activity: S.String, fileName: S.String }),
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, fact)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Imported', '', ${r.at},
          json_object('_tag', 'Imported', 'created', created, 'updated', updated, 'fileName', ${r.fileName})
        FROM importBatch WHERE organizationId = ${r.org} AND id = ${r.batch} AND ${thisConfirm(r.org, r.batch)}`
  })

  // What the span says: the import and the revision it was made on, the row counts by status in the plan (they
  // add up to `import.rows`), how it ended, and `refused` for each answer that wrote nothing. Never the file's name.
  // The same is logged once, as one Info line: a Confirm that wrote nothing is then more than an HTTP status.
  const commitSpan: {
    (
      write: ConfirmWrite
    ): <R>(effect: Effect.Effect<Confirmed, StorageFailure, R>) => Effect.Effect<Confirmed, StorageUnavailable, R>
    <R>(
      effect: Effect.Effect<Confirmed, StorageFailure, R>,
      write: ConfirmWrite
    ): Effect.Effect<Confirmed, StorageUnavailable, R>
  } = dual(
    2,
    <R>(
      effect: Effect.Effect<Confirmed, StorageFailure, R>,
      write: ConfirmWrite
    ): Effect.Effect<Confirmed, StorageUnavailable, R> => {
      const rows = write.plan.rows
      const asked = {
        "import.id": write.draft,
        "import.revision": write.expected,
        "import.rows": rows.length,
        "import.rows.created": A.countBy(rows, PlannedRow.guards.Ready),
        "import.rows.updated": A.countBy(rows, PlannedRow.guards.Update),
        "import.rows.already_there": A.countBy(rows, PlannedRow.guards.Already),
        "import.rows.not_imported": A.countBy(rows, PlannedRow.guards.NotImported)
      } as const
      return effect.pipe(
        storageRefused({ step: "Imports.commit", during: "Write" }),
        Span.before(asked),
        Span.after((done) => ({ "import.result": done.kind })),
        Effect.tap((done) =>
          Span.line(Confirmed.guards.Confirmed(done) ? "Confirm wrote the import" : "Confirm wrote nothing", {
            ...asked,
            "import.result": done.kind
          })
        ),
        Span.outcome((done) => !Confirmed.guards.Confirmed(done))
      )
    }
  )

  const commit = Effect.fn("Imports.commit")(
    function* (write: ConfirmWrite): Effect.fn.Return<Confirmed, S.SchemaError | D1Error> {
      const audit = write.audit
      const scope = CommitScope.make({
        org: audit.organizationId,
        actor: audit.actorId,
        name: audit.actorName,
        id: write.draft,
        batch: write.confirm,
        at: audit.createdAt
      })
      const rows = write.plan.rows
      const written = plannedItems(write.plan)
      const ready = A.filter(written, PlannedRow.guards.Ready)
      const replacing = A.filter(written, PlannedRow.guards.Update)
      const entries = (list: ReadonlyArray<readonly [(typeof written)[number], string]>) =>
        itemPieces(
          A.map(list, ([row, id]) =>
            ItemInsert.make({
              ...row.item,
              id,
              rowNumber: row.rowNumber,
              part: row.part
            })
          )
        )
      const items = yield* entries(A.zip(ready, write.itemIds))
      const replacements = yield* entries(A.map(replacing, (row) => [row, ""] as const))
      const outcomes = yield* outcomePieces(A.map(rows, outcomeInsertOf))
      const changes = yield* changePieces(A.flatMap(written, plannedChanges))
      const lists = { org: audit.organizationId, id: write.draft, write: write.confirm }
      const reads = yield* putRead(lists, write.read)
      const unsaved = yield* decisionPieces(write.unsaved.set)
      const cleared = yield* textPieces(write.unsaved.clear)
      const answers = yield* batch([
        ...reads,
        insertBatch({ ...scope, stamp: write.stamp, expected: write.expected, ...guardOf(write.confirm, write.read) }),
        ...A.map(unsaved, (entries) => saveAtConfirm({ ...scope, entries })),
        ...A.map(cleared, (rowIds) => clearAtConfirm({ ...scope, rowIds })),
        closeDraft(scope),
        ...A.map(items, (chunk) => insertItems({ ...scope, items: chunk })),
        ...A.map(replacements, (chunk) => keepReplaced({ ...scope, items: chunk })),
        ...A.map(replacements, (chunk) => replaceItems({ ...scope, items: chunk })),
        ...A.map(outcomes, (chunk) => insertOutcomes({ ...scope, outcomes: chunk })),
        ...A.map(changes, (chunk) => insertChanges({ ...scope, changes: chunk })),
        countBatch(scope),
        importedLine({ ...scope, activity: audit.id, fileName: write.fileName }),
        dropLists(lists)
      ])
      // Only the confirm's own row and the close answer one, and only when this batch confirmed the import.
      if (A.some(answers, A.isReadonlyArrayNonEmpty)) return Confirmed.cases.Confirmed.make({})
      // Nothing was written. Still open at another revision: the draft moved on. Still open at the revision the confirm
      // was made on: a stored item its judgement read changed (revisions only go up, so the draft never came back).
      const open = yield* run(openRevision(Scope.make({ org: audit.organizationId, id: write.draft })))
      return O.match(A.head(open), {
        onNone: () => Confirmed.cases.Closed.make({}),
        onSome: (row) =>
          row.revision === write.expected
            ? Confirmed.cases.ItemsChanged.make({})
            : Confirmed.cases.Moved.make({ revision: row.revision })
      })
    },
    commitSpan<never>
  )

  return { commit }
}
