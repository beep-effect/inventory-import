/**
 * Removing an import nobody needs, in one batch: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"

import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { Member } from "@inventory/kernel/Member"

import type { ImportStoreKit } from "../ImportStore.adapter.ts"
import { Acting } from "./importRows.ts"
import { storageRefused } from "./storage.ts"

/** The member that removes an import. */
export const removingOf = (
  deps: ImportStoreKit & {
    readonly stillOpen: {
      (id: string): (org: string) => Statement.Fragment
      (org: string, id: string): Statement.Fragment
    }
  }
) => {
  const { sql, batch, random, now, Scope, Ids, RemoveRequest, stillOpen } = deps

  // -- Removing an import nobody needs --------------------------------------------------------------------

  // An import may be removed while it is open and has no item in force: never confirmed, or every confirm taken
  // back with nothing kept. Its items, if any, would point at it (and the foreign key would refuse anyway).
  // A replace still in force keeps it too: its copy of the item as it was is what a take-back puts back.
  const removable: {
    (id: string): (org: string) => Statement.Fragment
    (org: string, id: string): Statement.Fragment
  } = dual(
    2,
    (org: string, id: string): Statement.Fragment => sql`(${stillOpen(org, id)}
      AND NOT EXISTS (SELECT 1 FROM item WHERE organizationId = ${org} AND importId = ${id})
      AND NOT EXISTS (SELECT 1 FROM importReplaced p JOIN importBatch b
          ON b.organizationId = p.organizationId AND b.id = p.batchId
        WHERE p.organizationId = ${org} AND p.importId = ${id} AND b.takeBackId IS NULL))`
  )
  const removedLine = D1.statement({
    Request: RemoveRequest,
    Result: NoRows,
    execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        SELECT ${r.activity}, ${r.org}, ${r.actor}, ${r.name}, 'Removed an import', ${r.detail}, ${r.at}
        WHERE ${removable(r.org, r.id)}`
  })
  // The children in the order their foreign keys need, each under the same condition, the import last.
  const removeFrom = (from: Statement.Fragment) =>
    D1.statement({
      Request: Scope,
      Result: NoRows,
      execute: (r) => sql`DELETE FROM ${from} WHERE organizationId = ${r.org} AND importId = ${r.id}
          AND ${removable(r.org, r.id)}`
    })
  const removeDraft = D1.statement({
    Request: Scope,
    Result: Ids,
    execute: (r) => sql`DELETE FROM importDraft WHERE organizationId = ${r.org} AND id = ${r.id}
        AND ${removable(r.org, r.id)} RETURNING id`
  })

  const remove: ImportStoreShape["remove"] = dual(
    2,
    Effect.fn("Imports.remove")(
      function* (draft: Draft, actor: Member): Effect.fn.Return<boolean, D1Error> {
        const at = yield* now
        const activity = yield* random.uuidV4()
        const scope = Scope.make({ org: actor.organizationId, id: draft.id }, { disableChecks: true })
        const rows = `${draft.rowCount} ${draft.rowCount === 1 ? "row" : "rows"}`
        // Every statement checks the same thing, so a retry, a second tab or a confirm landing in between writes
        // nothing twice and never deletes an import whose items are in the system. D1 has no interactive transaction,
        // so the audit line is written first, while the check can still be true, and the import last.
        const answers = yield* batch([
          removedLine(
            RemoveRequest.make(
              {
                ...Acting.ofMember(actor),
                id: draft.id,
                activity,
                detail: `${draft.fileName}: ${rows}, ${O.isNone(draft.importedAt) ? "nothing had been imported" : "every item it created had been taken back"}`,
                at
              },
              { disableChecks: true }
            )
          ),
          removeFrom(sql`importSuggestion`)(scope),
          removeFrom(sql`importDecision`)(scope),
          removeFrom(sql`importChunk`)(scope),
          removeFrom(sql`importChange`)(scope),
          removeFrom(sql`importOutcome`)(scope),
          removeFrom(sql`importReplaced`)(scope),
          removeFrom(sql`importBatch`)(scope),
          removeDraft(scope)
        ])
        // The last statement returns the import's id only when this batch was the one that removed it.
        return O.isSome(A.last(answers[8]))
      },
      storageRefused({ step: "Imports.remove", during: "write" })
    )
  )

  return { remove }
}
