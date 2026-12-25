/**
 * The confirm: a part of `ImportStore.adapter.ts`. The one thing not to break: it is the only statement that adds to
 * `item`, one atomic batch whose every statement checks that this write is the one confirming the import: its press's
 * row is there and the import is still open at the revision the press was made on. The last statement closes the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, or, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"
import * as Span from "@beep/observability/Span"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { activity } from "@inventory/access-host/Activity.table"
import { CatalogStamp } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { withActingOperator } from "@inventory/kernel/Activity"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importReplaced } from "../ImportReplaced.table.ts"
import { item } from "../Item.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import { activityColumns } from "./auditLine.ts"
import { plannedChanges } from "./changeInsert.ts"
import { $I } from "./identity.ts"
import type { ImportStoreKit } from "./importKit.ts"
import type { ImportLists } from "./importLists.ts"
import { guardOf, itemsAsRead } from "./importLists.ts"
import { ItemInsert, ItemsPiece, OutcomeInsert, outcomeInsertOf } from "./importRows.ts"
import { fieldsFromJson, fromJson, piece } from "./pieces.ts"
import type { StorageFailure } from "./storage.ts"
import { storageRefused } from "./storage.ts"

// An item's values as a piece carries them, each under its column's own name.
const itemValues = {
  name: "name",
  description: "description",
  category: "category",
  uom: "uom",
  unitCost: "unitCost",
  quantityOnHand: "quantityOnHand",
  reorderPoint: "reorderPoint",
  isActive: "isActive",
  lotTracked: "lotTracked",
  tags: "tags",
  firstReceivedOn: "firstReceivedOn",
  discontinuedOn: "discontinuedOn",
  dimensions: "dimensions",
  vendors: "vendors"
} as const

// The item's values an edit can change that the model's row holds under the column's own name.
const editedValues = {
  name: "name",
  description: "description",
  category: "category",
  uom: "uom",
  unitCost: "unitCost",
  quantityOnHand: "quantityOnHand",
  reorderPoint: "reorderPoint",
  lotTracked: "lotTracked",
  firstReceivedOn: "firstReceivedOn"
} as const

type Pressed = { readonly db: DrizzleBuilders; readonly org: string; readonly id: string; readonly expected: number }
// The import is still open at the revision the confirm was made on.
const openAtPress = (input: Pressed): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(importDraft)
      .where(
        and(
          eq(importDraft.organizationId, input.org),
          eq(importDraft.id, input.id),
          eq(importDraft.status, sql`'Open'`),
          eq(importDraft.revision, input.expected)
        )
      )
  )
// The two lines a confirm can write, each named by its fact.
const ImportedTag = LiteralKit(["Imported", "FinishedImport"]).pipe(
  $I.annotate("ImportedTag", {
    description: "The fact of a confirm's Activity line: its own, or that of one finished late"
  })
)
// This write is the one confirming the import: every statement after the confirm's own row checks it. The row alone
// does not say so, as one press can have two writers (its own request, and whoever finishes it after a cut-off): the
// one that wrote first closed the import and moved its revision on, so the other finds the row and not the revision.
const thisConfirm = (input: Pressed & { readonly batch: string }): SQL =>
  sql`(${exists(
    input.db
      .select({ one: sql`1` })
      .from(importBatch)
      .where(and(eq(importBatch.organizationId, input.org), eq(importBatch.id, input.batch)))
  )} AND ${openAtPress(input)})`
// The revision the draft is at, as a value inside a statement.
const draftRevision = (input: { readonly db: DrizzleBuilders; readonly org: string; readonly id: string }): SQL =>
  sql`${input.db
    .select({ revision: importDraft.revision })
    .from(importDraft)
    .where(and(eq(importDraft.organizationId, input.org), eq(importDraft.id, input.id)))}`
// A row counts as created only if its item is really there: a ready row whose code someone else stored in the
// meantime is reported as already there, never as created. A row an earlier confirm created is created still.
const landed = (input: { readonly db: DrizzleBuilders; readonly org: string; readonly id: string }): SQL =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(item)
      .where(
        and(
          eq(item.organizationId, input.org),
          eq(item.importId, input.id),
          eq(item.sourceRow, sql`json_extract(value, '$.rowNumber')`),
          eq(item.sourcePart, sql`json_extract(value, '$.part')`)
        )
      )
  )
// A decision column the confirm writes only when the decision changed; the rest of the row is kept as it is.
const whenChanged = (column: keyof typeof importDecision.$inferSelect): SQL =>
  sql`CASE WHEN ${importDecision.decisionJson} IS NOT excluded.decisionJson THEN ${sql.raw(`excluded.${column}`)}
    ELSE ${importDecision[column]} END`

/**
 * The member that writes a confirm, its statements resolved once.
 *
 * @category constructors
 */
export const confirmOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit & Pick<ImportLists, "dropLists" | "putRead" | "openRevision">
): Effect.fn.Return<Pick<ImportStoreShape, "commit">, never, Drizzle> {
  const {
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
    putRead,
    openRevision
  } = deps

  // -- The confirm ---------------------------------------------------------------------------------------

  // The confirm's own row is written first, and only while the import is open at the revision the confirm was made on
  // and the stored items its judgement read are as they were. Every statement after it asks for that row and for the
  // import still open at that revision, and the last one closes the import and moves its revision on. So a second
  // confirm (a double click, a retry, another tab), one made on a draft somebody has changed since, and a second write
  // of the same press, which finds the first one's row but the import closed, or reopened at a later revision, each
  // write nothing at all.
  const insertBatch = yield* Drizzle.statement({
    Request: S.Struct({
      ...CommitScope.fields,
      operator: DisplayName.pipe(S.OptionFromNullOr),
      locale: S.OptionFromNullOr(CatalogStamp.fields.locale),
      catalogHash: S.OptionFromNullOr(CatalogStamp.fields.catalogHash),
      ...ItemsGuard.fields
    }),
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .insert(importBatch)
        .select(
          db
            .select({
              id: sql`${r.batch}`.as("id"),
              organizationId: sql`${r.org}`.as("organizationId"),
              importId: sql`${r.id}`.as("importId"),
              confirmedById: sql`${r.actor}`.as("confirmedById"),
              confirmedByName: sql`${r.name}`.as("confirmedByName"),
              confirmedOperator: sql`${r.operator}`.as("confirmedOperator"),
              confirmedAt: sql`${r.at}`.as("confirmedAt"),
              locale: sql`${r.locale}`.as("locale"),
              catalogHash: sql`${r.catalogHash}`.as("catalogHash")
            })
            .from(sql`(SELECT 1)`)
            .where(
              and(
                openAtPress({ db, org: r.org, id: r.id, expected: r.expected }),
                itemsAsRead({ db, org: r.org, id: r.id, guard: r })
              )
            )
        )
        .returning({ id: importBatch.id })
  })
  const closeDraft = yield* Drizzle.statement({
    Request: CommitScope,
    Result: Ids,
    // One revision on: a confirmed import is never taken for the open one of the same revision. What its matches
    // took back is let go: there is nothing left to name, and from this revision on it is kept again.
    build: ({ request: r, db }) =>
      db
        .update(importDraft)
        .set({
          status: sql`'Imported'`,
          revision: sql`${importDraft.revision} + 1`,
          importedBy: r.name,
          importedAt: r.at,
          takenBackJson: sql`'[]'`,
          takenBackFrom: sql`${importDraft.revision} + 1`
        })
        .where(
          and(
            eq(importDraft.organizationId, r.org),
            eq(importDraft.id, r.id),
            thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
          )
        )
        .returning({ id: importDraft.id })
  })
  // The confirming person's own decisions not saved yet, under their name, in the confirm's own write: after the
  // confirm's row, so only the confirm that won writes them.
  const saveAtConfirm = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, entries: piece(DecisionEntry) }),
    Result: NoRows,
    // Saved at the revision the confirm moves the draft to when it closes it, after this.
    // Each row it names was last saved by the confirming person, on the revision the draft is at before the close,
    // changed or not; a changed one is theirs too.
    build: ({ request: r, db }) =>
      db
        .insert(importDecision)
        .select(
          db
            .select({
              importId: sql`${r.id}`.as("importId"),
              organizationId: sql`${r.org}`.as("organizationId"),
              ...fieldsFromJson({ of: "value", keys: { rowId: "rowId", decisionJson: "json" } }),
              decidedById: sql`${r.actor}`.as("decidedById"),
              decidedByName: sql`${r.name}`.as("decidedByName"),
              updatedAt: sql`${r.at}`.as("updatedAt"),
              savedRevision: sql`${draftRevision({ db, org: r.org, id: r.id })} + 1`.as("savedRevision"),
              lastSavedById: sql`${r.actor}`.as("lastSavedById"),
              lastSavedRevision: sql`${draftRevision({ db, org: r.org, id: r.id })}`.as("lastSavedRevision")
            })
            .from(sql`json_each(${r.entries})`)
            .where(thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected }))
        )
        .onConflictDoUpdate({
          target: [importDecision.organizationId, importDecision.importId, importDecision.rowId],
          set: {
            decidedById: whenChanged("decidedById"),
            decidedByName: whenChanged("decidedByName"),
            updatedAt: whenChanged("updatedAt"),
            savedRevision: whenChanged("savedRevision"),
            decisionJson: sql`excluded.decisionJson`,
            lastSavedById: sql`excluded.lastSavedById`,
            lastSavedRevision: sql`excluded.lastSavedRevision`
          }
        })
  })
  const clearAtConfirm = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, rowIds: piece(S.String) }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .delete(importDecision)
        .where(
          and(
            eq(importDecision.organizationId, r.org),
            eq(importDecision.importId, r.id),
            sql`${importDecision.rowId} IN (SELECT value FROM json_each(${r.rowIds}))`,
            thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
          )
        )
  })
  // One statement per 500 rows, the rows as one JSON value read with json_each: a handful of bound values a
  // statement however many rows it writes. A stored code is left as it is (ON CONFLICT DO NOTHING).
  const insertItems = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .insert(item)
        .select(
          db
            .select({
              ...fieldsFromJson({ of: "value", keys: { id: "id" } }),
              organizationId: sql`${r.org}`.as("organizationId"),
              ...fieldsFromJson({ of: "value", keys: { sku: "sku", skuKey: "skuKey", ...itemValues } }),
              importId: sql`${r.id}`.as("importId"),
              batchId: sql`${r.batch}`.as("batchId"),
              ...fieldsFromJson({ of: "value", keys: { sourceRow: "rowNumber", sourcePart: "part" } }),
              createdById: sql`${r.actor}`.as("createdById"),
              createdBy: sql`${r.name}`.as("createdBy"),
              createdAt: sql`${r.at}`.as("createdAt")
            })
            .from(sql`json_each(${r.items})`)
            .where(thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected }))
        )
        .onConflictDoNothing({ target: [item.organizationId, item.skuKey] })
  })
  // An item the model created can be edited before this write: the edit then found no item here to write to. So each
  // item just written whose row in the model is past its first revision takes that row's values and revision, with who
  // edited it last and when. The edit is looked for since the model created the item, never since this press: a press
  // that failed here leaves the item in the model, and the next press writes it. SQLite reads a bare column beside
  // max() from the row that holds the maximum, and CROSS JOIN keeps the order: this press's items, then their rows.
  const keepEdits = yield* Drizzle.statement({
    Request: CommitScope,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(item)
        .set({
          ...fromJson({ of: "e.fields", keys: editedValues }),
          isActive: sql`json_extract(e.fields, '$.stocking.kind') = 'Active'`,
          discontinuedOn: sql`json_extract(e.fields, '$.stocking.on')`,
          aisleLabel: sql`nullif(e.aisle, '')`,
          revision: sql`e.revision`,
          updatedById: sql`e.actorId`,
          updatedBy: sql`e.actorName`,
          updatedAt: sql`e.editedAt`
        })
        .from(
          sql`(SELECT found.rowid AS at, made.fields AS fields, made.aisle AS aisle, made.revision AS revision,
              line.actorId AS actorId, line.actorName AS actorName, max(line.createdAt) AS editedAt
            FROM ${item} AS found
            CROSS JOIN ${itemRow} AS made ON made.organizationId = ${r.org} AND made.item = ${r.org} || '/' || found.skuKey
              AND made.importId = ${r.id} AND made.revision > 1
            CROSS JOIN ${activity} AS line ON line.organizationId = ${r.org} AND line.action = 'ItemEdited'
              AND line.createdAt >= made.createdAt AND json_extract(line.fact, '$.sku') = found.skuKey
            WHERE found.organizationId = ${r.org} AND found.batchId = ${r.batch}
            GROUP BY found.rowid) AS e`
        )
        .where(
          and(
            sql`${item}.rowid = e.at`,
            eq(item.organizationId, r.org),
            eq(item.batchId, r.batch),
            thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
          )
        )
  })
  // Before a replace, in the same batch: the stored item as it is, so a take-back of this confirm can put it back.
  // revisionAfter is the revision the replace below gives it; one copy per item, however many rows name it. CROSS JOIN
  // keeps the order written: each row of the piece finds its item by the SKU's index. Left to choose, SQLite reads every
  // item of the organization and scans the piece for each, which at 50,000 items takes minutes. The item's columns are
  // read as expressions: Drizzle refuses a bare column of a table the select's own source does not name.
  const keepReplaced = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .insert(importReplaced)
        .select(
          db
            .select({
              organizationId: sql`${r.org}`.as("organizationId"),
              importId: sql`${r.id}`.as("importId"),
              batchId: sql`${r.batch}`.as("batchId"),
              itemId: sql`${item.id}`.as("itemId"),
              ...fieldsFromJson({ of: "j.value", keys: { sourceRow: "rowNumber", sourcePart: "part" } }),
              ...R.map(itemValues, (column) => sql`${item[column]}`.as(column)),
              revision: sql`${item.revision}`.as("revision"),
              updatedById: sql`${item.updatedById}`.as("updatedById"),
              updatedBy: sql`${item.updatedBy}`.as("updatedBy"),
              updatedAt: sql`${item.updatedAt}`.as("updatedAt"),
              revisionAfter: sql`${item.revision} + 1`.as("revisionAfter")
            })
            .from(
              sql`json_each(${r.items}) AS j
                CROSS JOIN ${item} ON ${item.organizationId} = ${r.org} AND ${item.skuKey} = json_extract(j.value, '$.skuKey')`
            )
            .where(thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected }))
        )
        .onConflictDoNothing({ target: [importReplaced.organizationId, importReplaced.batchId, importReplaced.itemId] })
  })
  // A stored item the person chose to replace with the file's row: every value but its SKU and its origin is
  // written over, and its revision goes up, so the import that created it can no longer take it back. Found as the copy
  // above finds it (LIMIT -1 keeps the subquery whole), then written by its rowid.
  const replaceItems = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, items: ItemsPiece }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .update(item)
        .set({
          ...fromJson({ of: "e.value", keys: itemValues }),
          revision: sql`${item.revision} + 1`,
          updatedById: r.actor,
          updatedBy: r.name,
          updatedAt: r.at
        })
        .from(
          sql`(SELECT found.rowid AS at, j.value AS value FROM json_each(${r.items}) AS j
            CROSS JOIN ${item} AS found ON found.organizationId = ${r.org} AND found.skuKey = json_extract(j.value, '$.skuKey')
            LIMIT -1) AS e`
        )
        .where(
          and(
            sql`${item}.rowid = e.at`,
            eq(item.organizationId, r.org),
            thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
          )
        )
  })
  const insertOutcomes = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, outcomes: piece(OutcomeInsert) }),
    Result: NoRows,
    build: ({ request: r, db }) => {
      const status = sql`json_extract(value, '$.status')`
      const created = landed({ db, org: r.org, id: r.id })
      const updatedOrCreated = sql`${status} = 'Update' OR ${created}`
      return db
        .insert(importOutcome)
        .select(
          db
            .select({
              importId: sql`${r.id}`.as("importId"),
              organizationId: sql`${r.org}`.as("organizationId"),
              ...fieldsFromJson({
                of: "value",
                keys: { rowNumber: "rowNumber", part: "part", sku: "sku", name: "name" }
              }),
              outcome: sql`CASE WHEN ${status} = 'Update' THEN 'Updated' WHEN ${created} THEN 'Created'
                WHEN ${status} = 'Ready' THEN 'Already' ELSE ${status} END`.as("outcome"),
              reason: sql`CASE WHEN ${updatedOrCreated} THEN ''
                WHEN ${status} = 'Ready' THEN json_object('_tag', 'AlreadyStoredAtWrite')
                ELSE json_extract(value, '$.reason') END`.as("reason"),
              reasonFormat: sql`CASE WHEN ${updatedOrCreated} THEN NULL
                WHEN ${status} = 'Ready' OR json_type(value, '$.reason') = 'object' THEN 'Case'
                ELSE NULL END`.as("reasonFormat"),
              decidedBy: sql`CASE WHEN ${updatedOrCreated} THEN NULL
                ELSE json_extract(value, '$.decidedBy') END`.as("decidedBy"),
              decidedByName: sql`CASE WHEN ${updatedOrCreated} THEN NULL
                ELSE json_extract(value, '$.decidedByName') END`.as("decidedByName")
            })
            .from(sql`json_each(${r.outcomes})`)
            .where(thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected }))
        )
        .onConflictDoUpdate({
          target: [importOutcome.organizationId, importOutcome.importId, importOutcome.rowNumber, importOutcome.part],
          set: {
            sku: sql`excluded.sku`,
            name: sql`excluded.name`,
            outcome: sql`excluded.outcome`,
            reason: sql`excluded.reason`,
            reasonFormat: sql`excluded.reasonFormat`,
            decidedBy: sql`excluded.decidedBy`,
            decidedByName: sql`excluded.decidedByName`
          }
        })
    }
  })
  // A changed value is recorded only for a row this confirm really created, and only once.
  const insertChanges = yield* Drizzle.statement({
    Request: S.Struct({ ...CommitScope.fields, changes: piece(ChangeInsert) }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db
        .insert(importChange)
        .select(
          db
            .select({
              importId: sql`${r.id}`.as("importId"),
              batchId: sql`${r.batch}`.as("batchId"),
              organizationId: sql`${r.org}`.as("organizationId"),
              ...fieldsFromJson({
                of: "value",
                keys: {
                  rowNumber: "rowNumber",
                  part: "part",
                  sku: "sku",
                  field: "field",
                  fromValue: "from",
                  toValue: "to",
                  source: "source",
                  decidedBy: "decidedBy",
                  decidedByName: "decidedByName",
                  how: "how",
                  basis: "basis"
                }
              }),
              basisFormat: sql`'Case'`.as("basisFormat"),
              ...fieldsFromJson({ of: "value", keys: { confidence: "confidence" } }),
              createdAt: sql`${r.at}`.as("createdAt")
            })
            .from(sql`json_each(${r.changes})`)
            .where(
              and(
                thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected }),
                or(
                  sql`json_extract(value, '$.status') = 'Update'`,
                  exists(
                    db
                      .select({ one: sql`1` })
                      .from(item)
                      .where(
                        and(
                          eq(item.organizationId, r.org),
                          eq(item.batchId, r.batch),
                          eq(item.sourceRow, sql`json_extract(value, '$.rowNumber')`),
                          eq(item.sourcePart, sql`json_extract(value, '$.part')`)
                        )
                      )
                  )
                )
              )
            )
        )
        .onConflictDoNothing({
          target: [
            importChange.organizationId,
            importChange.batchId,
            importChange.rowNumber,
            importChange.part,
            importChange.field
          ]
        })
  })
  // What the confirm did, counted from the rows it stored above, in the same batch.
  const countBatch = yield* Drizzle.statement({
    Request: CommitScope,
    Result: NoRows,
    build: ({ request: r, db }) => {
      const outcomes = (outcome: string): SQL =>
        sql`${db
          .select({ n: sql`COUNT(*)` })
          .from(importOutcome)
          .where(
            and(
              eq(importOutcome.organizationId, r.org),
              eq(importOutcome.importId, r.id),
              eq(importOutcome.outcome, sql.raw(`'${outcome}'`))
            )
          )}`
      return db
        .update(importBatch)
        .set({
          created: sql`${db
            .select({ n: sql`COUNT(*)` })
            .from(item)
            .where(and(eq(item.organizationId, r.org), eq(item.batchId, r.batch)))}`,
          updated: outcomes("Updated"),
          already: outcomes("Already"),
          notImported: outcomes("NotImported")
        })
        .where(
          and(
            eq(importBatch.organizationId, r.org),
            eq(importBatch.id, r.batch),
            thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
          )
        )
    }
  })
  // The confirm's own line, and the second one of a confirm finished late: the fact's tag is the stored action.
  const importedLine = yield* Drizzle.statement({
    Request: S.Struct({
      ...CommitScope.fields,
      tag: ImportedTag,
      activity: S.String,
      fileName: S.String,
      operator: S.String.pipe(S.OptionFromNullOr)
    }),
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(activity).select(
        db
          .select({
            ...activityColumns(r, {
              action: sql`${r.tag}`.as("action"),
              detail: sql`''`.as("detail"),
              fact: sql`json_object('_tag', ${r.tag}, 'created', ${importBatch.created}, 'updated', ${importBatch.updated},
              'fileName', ${r.fileName})`.as("fact")
            }),
            pressId: sql`${r.batch}`.as("pressId")
          })
          .from(importBatch)
          .where(
            and(
              eq(importBatch.organizationId, r.org),
              eq(importBatch.id, r.batch),
              thisConfirm({ db, org: r.org, id: r.id, batch: r.batch, expected: r.expected })
            )
          )
      )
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
      const audit = yield* withActingOperator(write.audit)
      const scope = CommitScope.make({
        org: audit.organizationId,
        actor: audit.actorId,
        name: audit.actorName,
        id: write.draft,
        batch: write.confirm,
        expected: write.expected,
        at: audit.createdAt
      })
      const rows = write.plan.rows
      const written = plannedItems(write.plan)
      const ready = A.filter(written, PlannedRow.guards.Ready)
      const replacing = A.filter(written, PlannedRow.guards.Update)
      const entries = (list: ReadonlyArray<readonly [(typeof written)[number], string]>) =>
        itemPieces(
          A.map(list, ([row, id]) =>
            ItemInsert.make(
              Struct.assign(row.item, {
                id,
                rowNumber: row.rowNumber,
                part: row.part
              })
            )
          )
        )
      const items = yield* entries(A.zip(ready, write.itemIds))
      const replacements = yield* entries(A.map(replacing, (row) => [row, ""] as const))
      const outcomes = yield* outcomePieces(A.map(rows, outcomeInsertOf))
      const changes = yield* changePieces(A.flatMap(written, plannedChanges))
      const lists = { org: audit.organizationId, id: write.draft, write: write.confirm }
      const reads = yield* putRead({ ...lists, read: write.read })
      const unsaved = yield* decisionPieces(write.unsaved.set)
      const cleared = yield* textPieces(write.unsaved.clear)
      const answers = yield* batch([
        ...reads,
        insertBatch(
          Struct.assign(
            Struct.assign(scope, {
              operator: audit.operator,
              locale: O.map(write.stamp, (stamp) => stamp.locale),
              catalogHash: O.map(write.stamp, (stamp) => stamp.catalogHash)
            }),
            guardOf({ write: write.confirm, read: write.read })
          )
        ),
        ...A.map(unsaved, (entries) => saveAtConfirm(Struct.assign(scope, { entries }))),
        ...A.map(cleared, (rowIds) => clearAtConfirm(Struct.assign(scope, { rowIds }))),
        ...A.map(items, (chunk) => insertItems(Struct.assign(scope, { items: chunk }))),
        ...(A.isReadonlyArrayNonEmpty(ready) ? [keepEdits(scope)] : []),
        ...A.map(replacements, (chunk) => keepReplaced(Struct.assign(scope, { items: chunk }))),
        ...A.map(replacements, (chunk) => replaceItems(Struct.assign(scope, { items: chunk }))),
        ...A.map(outcomes, (chunk) => insertOutcomes(Struct.assign(scope, { outcomes: chunk }))),
        ...A.map(changes, (chunk) => insertChanges(Struct.assign(scope, { changes: chunk }))),
        countBatch(scope),
        // The confirm's line, where it is kept with the write; where the model took the press, its `ImportBatches`
        // keeps it, and none is written here.
        ...(LineKept.is.WithTheWrite(write.line)
          ? [
              importedLine(
                Struct.assign(scope, {
                  tag: ImportedTag.Enum.Imported,
                  activity: audit.id,
                  fileName: write.fileName,
                  operator: audit.operator
                })
              )
            ]
          : []),
        // Finished late: said in a line of its own beside the import's, wherever that one is kept.
        ...write.finishedLate.pipe(
          O.toArray,
          A.map((late) =>
            importedLine(
              Struct.assign(scope, {
                tag: ImportedTag.Enum.FinishedImport,
                activity: late.id,
                fileName: write.fileName,
                operator: late.operator,
                at: late.createdAt
              })
            )
          )
        ),
        // Last: every statement above asks for the import still open.
        closeDraft(scope),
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
})
