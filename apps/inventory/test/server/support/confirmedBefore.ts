/**
 * A confirm as the retired tables hold one from before the catalog's model ran: the items in `item`, the press in
 * `importBatch`, each row's outcome in `importOutcome`, the draft marked imported and its line in `activity`, put there
 * by SQL with nothing sent to the model. A test that such an import is gone from the app, with what it stored left as it
 * is, starts here, because nothing in the app writes these tables. The one thing not to break: the rows are the staged
 * file's own, planned by the rules a confirm uses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPlan, plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { carryDecisions, itemsOfRow, noHistory, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** The items of the confirm as one bound value, read with `json_each`: D1 binds at most 100 values a statement. */
const encodeItems = S.encodeEffect(
  S.fromJsonString(
    S.Array(
      S.Struct({
        id: S.String,
        row: S.Int,
        sku: S.String,
        name: S.String,
        category: S.String,
        uom: S.String,
        unitCost: S.String
      })
    )
  )
)

/** Stores the staged import `id` as confirmed by `member` in the retired tables alone. */
export const confirmedBeforeTheModel = Effect.fn("test.confirmedBeforeTheModel")(function* (input: {
  readonly id: ImportId
  readonly member: Member
}): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError | StorageUnavailable, ImportStore | SqlClient.SqlClient> {
  const { id, member } = input
  const store = yield* ImportStore
  const sql = yield* SqlClient.SqlClient
  const found = yield* store.find(id, member.organizationId)
  // The caller staged it: a test that finds none has a broken upload, not a refusal to check.
  const draft = yield* Effect.fromOption(found).pipe(Effect.orDie)
  const table = yield* store.table(draft, member.organizationId)
  const choices = yield* store.choices(draft)
  const saved = yield* store.decisions(id, member.organizationId)
  const read = { table, choices, itemsOf: itemsOfRow }
  const reviewed = review({
    ...noHistory,
    ...read,
    formatters: englishReviewFormatters,
    decisions: carryDecisions({ ...read, decisions: saved.decisions, mode: ruleFixes }),
    storedItems: []
  })
  const plan = confirmPlan({ draft: id, review: reviewed, authors: saved.authors })
  const ready = A.filter(plannedItems(plan), PlannedRow.guards.Ready)
  const items = yield* encodeItems(
    A.map(ready, ({ item, rowNumber }) => ({
      id: SecureRandom.uuidV4Unsafe(),
      row: rowNumber,
      sku: item.sku,
      name: item.name,
      category: item.category,
      uom: item.uom,
      unitCost: BigDecimal.format(item.unitCost)
    }))
  )
  const now = yield* DateTime.now
  const at = DateTime.formatIso(now)
  const org = member.organizationId
  const press = SecureRandom.uuidV4Unsafe()
  yield* sql`INSERT INTO importBatch (id, organizationId, importId, confirmedById, confirmedByName, confirmedAt, created)
    VALUES (${press}, ${org}, ${id}, ${member.id}, ${member.name}, ${at}, ${ready.length})`
  yield* sql`INSERT INTO item (id, organizationId, sku, skuKey, name, category, uom, unitCost, importId, batchId,
      sourceRow, createdById, createdBy, createdAt)
    SELECT value ->> 'id', ${org}, value ->> 'sku', value ->> 'sku', value ->> 'name', value ->> 'category',
      value ->> 'uom', value ->> 'unitCost', ${id}, ${press}, value ->> 'row', ${member.id}, ${member.name}, ${at}
    FROM json_each(${items})`
  yield* sql`INSERT INTO importOutcome (organizationId, importId, rowNumber, sku, name, outcome, reason)
    SELECT ${org}, ${id}, value ->> 'row', value ->> 'sku', value ->> 'name', 'Created', '' FROM json_each(${items})`
  yield* sql`UPDATE importDraft SET status = 'Imported', revision = revision + 1, importedBy = ${member.name},
      importedAt = ${at} WHERE organizationId = ${org} AND id = ${id}`
  yield* sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, pressId, fact)
    VALUES (${SecureRandom.uuidV4Unsafe()}, ${org}, ${member.id}, ${member.name}, 'Imported', '', ${at}, ${press},
      json_object('_tag', 'Imported', 'created', ${ready.length}, 'updated', 0, 'fileName', ${draft.fileName}))`
})
