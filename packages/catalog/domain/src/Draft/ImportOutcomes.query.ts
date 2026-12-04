/**
 * The rows of the Result step for one import, paged: each row of the file with what its confirm's items came to and,
 * for a row not created or replaced, why. It is what the download of the rows not imported reads to its last page. A
 * query has no total and no page number, only a cursor: the totals are `ImportResultCounts`', and each equals the rows
 * of its outcome these pages hold.
 *
 * **Details**
 *
 * The one thing not to break: no row is handed out before the confirm's items are written. Until then the answer is an
 * empty last page, never a part of the rows; the screen reads `ImportResultCounts` first, which says the items are
 * being written.
 *
 * Who may read it: as `ImportResultCounts`, every member of the import's organization while the record holds them; the
 * handler checks it itself and answers anybody else `ImportNotFound`. Registered with `ImportBatches`, as
 * `ImportResultCounts` is, and not read by the Result step yet.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import { mayRead, notThere, organizationOf } from "../Import/ImportReader.rules.ts"
import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { ImportBatches } from "./ImportBatches.projection.ts"
import { ImportResultStore } from "./ImportResultStore.port.ts"

/**
 * The rows of one import's file with what its confirm's items came to and why, by row, once they are written
 *
 * **Details**
 *
 * One page of an import's rows with their outcome and reason, by row then part.
 *
 * At most 500 rows a page, 200 when the caller does not say; a file of 50,000 rows is 100 reads to its end.
 *
 * @category models
 */
export class ImportOutcomes extends Domain.Query(
  "ImportOutcomes",
  {
    input: { importId: ImportKey.annotateKey({ description: "The import whose rows are read" }) },
    success: RowOutcome,
    paged: true,
    waitsFor: [ImportBatches],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("ImportOutcomes", {
    description:
      "The rows of one import's file with what its confirm's items came to and why, by row, once they are written"
  })
) {}

/**
 * The handler of `ImportOutcomes`: the same check as `ImportResultCounts`', then one page of what `ImportBatches`
 * stored.
 *
 * @category layers
 */
export const ImportOutcomesLive = ImportOutcomes.toLayer(
  Effect.gen(function* () {
    const store = yield* ImportResultStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    return Effect.fn("ImportOutcomes.read")(function* (
      { importId },
      { after, take }
    ): Effect.fn.Return<Domain.Query.Page<RowOutcome>, ImportNotFound | StorageUnavailable, CurrentActor> {
      const actor = yield* CurrentActor
      const life = yield* imports.get(Import.ref(importId))
      if (!(yield* mayRead({ organization: organizationOf(life), actor, sessions }))) return yield* notThere
      return yield* store.outcomes({ importId, organizationId: actor.organizationId, after, take })
    })
  }),
  { take: { default: 200, max: 500 } }
)
