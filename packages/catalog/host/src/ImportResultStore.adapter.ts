/**
 * `ImportResultStore` on D1: the Result step's numbers and rows read from today's tables through the import store's
 * own statements (`findDraft`, `findOutcomes`, `findFixed` in `ImportStore.adapter.ts`), the same reads the import's
 * view makes today (`viewWith` in `Imports.handler.ts`). It adds no SQL: a second definition of those reads would be
 * a second answer to the same question.
 *
 * The one thing not to break: the numbers are tallied from the stored outcome rows, as today, so they add up to the
 * file's rows. Today's confirm writes `importDraft`'s who and when, `importOutcome` and `importChange` in one atomic
 * batch, so on D1 a confirm is never seen being written: once who and when are stored, the rows are. When
 * `ImportBatches` writes these tables (the cutover), a confirm is recorded first with no count and this adapter reads
 * `importBatch`'s counts to tell "being written" (decision 18).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StoredResult } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { OrganizationId } from "@inventory/kernel/Ids"

/**
 * `ImportResultStore` over the import store on D1.
 *
 * **Gotchas**
 *
 * A page reads every outcome row of the import and hands out one page of them: `findOutcomes` has no cursor. A file of
 * 50,000 rows read to its end in pages of 500 reads its rows 100 times; a statement keyed by row and part is for the
 * cutover, when the query is served.
 *
 * @category layers
 * @since 0.0.0
 */
export const ImportResultStoreD1: Layer.Layer<ImportResultStore, never, ImportStore> = Layer.effect(
  ImportResultStore,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    // The import's standing confirm as `importDraft` holds it: who and when, while the import is not open again.
    const standing = Effect.fn("ImportResultStore.standing")(function* (asked: {
      readonly importId: string
      readonly organizationId: string
    }): Effect.fn.Return<O.Option<{ readonly importedBy: string; readonly importedAt: StoredResult["importedAt"] }>> {
      const draft = yield* imports.find(asked.importId, OrganizationId.make(asked.organizationId))
      return O.flatMap(
        O.filter(draft, (found) => !DraftStatus.is.open(found.status)),
        (found) => O.all({ importedBy: found.importedBy, importedAt: found.importedAt })
      )
    })
    const latest: ImportResultStoreShape["latest"] = Effect.fn("ImportResultStore.latest")(
      function* (asked): Effect.fn.Return<O.Option<StoredResult>> {
        const confirm = yield* standing(asked)
        if (O.isNone(confirm)) return O.none()
        const organizationId = OrganizationId.make(asked.organizationId)
        const outcomes = yield* imports.outcomes(asked.importId, organizationId)
        const fixed = yield* imports.fixed(asked.importId, organizationId)
        return O.some({ ...confirm.value, stored: O.some({ outcomes, fixed }) })
      }
    )
    const outcomes: ImportResultStoreShape["outcomes"] = Effect.fn("ImportResultStore.outcomes")(
      function* (asked): Effect.fn.Return<ReturnType<typeof outcomesPageOf>> {
        const confirm = yield* standing(asked)
        const rows: ReadonlyArray<RowOutcome> = O.isSome(confirm)
          ? yield* imports.outcomes(asked.importId, OrganizationId.make(asked.organizationId))
          : []
        return outcomesPageOf({ rows, after: asked.after, take: asked.take })
      }
    )
    return ImportResultStore.of({ latest, outcomes })
  })
)
