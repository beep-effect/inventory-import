/**
 * Removing an import nobody needs, in one batch: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, isNull, notExists, sql } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { Member } from "@inventory/kernel/Member"

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importChunk } from "../ImportChunk.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importReplaced } from "../ImportReplaced.table.ts"
import { importSuggestion } from "../ImportSuggestion.table.ts"
import { item } from "../Item.table.ts"
import { actingOperatorName, activityColumns } from "./auditLine.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { Acting } from "./importRows.ts"
import type { PreservedLines } from "./preserveConfirmLines.ts"
import { preserveConfirmLines } from "./preserveConfirmLines.ts"
import { storageRefused } from "./storage.ts"

// An import may be removed while it is open and has no item in force: never confirmed, or every confirm taken back
// with nothing kept. Its items, if any, would point at it (and the foreign key would refuse anyway). A replace still
// in force keeps it too: its copy of the item as it was is what a take-back puts back.
const removable = (input: {
  readonly db: DrizzleBuilders
  readonly org: string
  readonly id: string
}): SQL | undefined => {
  const { db, org, id } = input
  return and(
    exists(
      db
        .select({ one: sql`1` })
        .from(importDraft)
        .where(and(eq(importDraft.organizationId, org), eq(importDraft.id, id), eq(importDraft.status, "Open")))
    ),
    notExists(
      db
        .select({ one: sql`1` })
        .from(item)
        .where(and(eq(item.organizationId, org), eq(item.importId, id)))
    ),
    notExists(
      db
        .select({ one: sql`1` })
        .from(importReplaced)
        .innerJoin(
          importBatch,
          and(eq(importBatch.organizationId, importReplaced.organizationId), eq(importBatch.id, importReplaced.batchId))
        )
        .where(
          and(eq(importReplaced.organizationId, org), eq(importReplaced.importId, id), isNull(importBatch.takeBackId))
        )
    )
  )
}

// The children in the order their foreign keys need, each under the same condition, the import last.
const children = [
  importSuggestion,
  importDecision,
  importChunk,
  importChange,
  importOutcome,
  importReplaced,
  importBatch
] as const

/**
 * The member that removes an import, its statements resolved once.
 *
 * @category constructors
 */
export const removingOf = Effect.fnUntraced(function* (
  deps: ImportStoreKit
): Effect.fn.Return<Pick<ImportStoreShape, "removePastTheModel">, never, Drizzle> {
  const { batch, random, now, Scope, Ids, RemoveRequest } = deps

  // -- Removing an import nobody needs --------------------------------------------------------------------

  const removedLine = yield* Drizzle.statement({
    Request: RemoveRequest,
    Result: NoRows,
    build: ({ request: r, db }) =>
      db.insert(activity).select(
        db
          .select(
            activityColumns(r, {
              action: sql`'Removed'`.as("action"),
              detail: sql`''`.as("detail"),
              fact: sql`${r.fact}`.as("fact")
            })
          )
          .from(sql`(SELECT 1)`)
          .where(removable({ db, org: r.org, id: r.id }))
      )
  })
  const removeFrom = (from: (typeof children)[number]) =>
    Drizzle.statement({
      Request: Scope,
      Result: NoRows,
      build: ({ request: r, db }) =>
        db
          .delete(from)
          .where(and(eq(from.organizationId, r.org), eq(from.importId, r.id), removable({ db, org: r.org, id: r.id })))
    })
  const preserveLines = (source: PreservedLines) =>
    Drizzle.statement({
      Request: Scope,
      Result: NoRows,
      build: ({ request: { org, id }, db }) =>
        preserveConfirmLines({ db, organizationId: org, importId: id, guard: removable({ db, org, id }), source })
    })
  const preserveModelLines = yield* preserveLines("Model")
  const preserveTakeBacks = yield* preserveLines("TakeBack")
  const preserveBatchLines = yield* preserveLines("Batch")
  const preserveModelAlone = yield* preserveLines("ModelAlone")
  const removeChildren = yield* Effect.forEach(children, removeFrom, { concurrency: 1 })
  const removeDraft = yield* Drizzle.statement({
    Request: Scope,
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .delete(importDraft)
        .where(
          and(eq(importDraft.organizationId, r.org), eq(importDraft.id, r.id), removable({ db, org: r.org, id: r.id }))
        )
        .returning({ id: importDraft.id })
  })

  const removePastTheModel: ImportStoreShape["removePastTheModel"] = dual(
    2,
    Effect.fn("Imports.removePastTheModel")(
      function* (draft: Draft, actor: Member): Effect.fn.Return<boolean, D1Error> {
        const at = yield* now
        const operator = yield* actingOperatorName
        const activity = yield* random.uuidV4()
        const scope = Scope.make({ org: actor.organizationId, id: draft.id })
        // Every statement checks the same thing, so a retry, a second tab or a confirm landing in between writes
        // nothing twice and never deletes an import whose items are in the system. D1 has no interactive transaction,
        // so the audit line is written first, while the check can still be true, and the import last.
        const answers = yield* batch([
          removedLine(
            RemoveRequest.make(
              Struct.assign(Acting.ofMember(actor), {
                id: draft.id,
                activity,
                fact: (O.isNone(draft.confirmed)
                  ? ActivityFact.cases.RemovedOpen
                  : ActivityFact.cases.RemovedAfterTakeBack
                ).make({ fileName: draft.fileName, rows: draft.rowCount }),
                at,
                operator
              })
            )
          ),
          preserveModelLines(scope),
          preserveBatchLines(scope),
          preserveTakeBacks(scope),
          preserveModelAlone(scope),
          ...A.map(removeChildren, (removeChild) => removeChild(scope)),
          removeDraft(scope)
        ])
        // The last statement returns the import's id only when this batch was the one that removed it.
        return A.last(answers).pipe(O.flatMap(A.last), O.isSome)
      },
      storageRefused({ step: "Imports.removePastTheModel", during: "Write" })
    )
  )

  return { removePastTheModel }
})
