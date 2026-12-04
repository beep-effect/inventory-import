/**
 * The Result step's numbers for one import: who confirmed and when, and once the confirm's items are written, what each
 * row came to, counted from what `ImportBatches` stored, with what the form-only rules changed. Asked with the
 * confirm's receipt as `atLeast`, it waits until `ImportBatches` has handled the confirm's events, and fails
 * `ConsistencyTimeout` after 10 seconds when it has not, never answering with zeros.
 *
 * **Details**
 *
 * The one thing not to break: nothing is counted before it is stored. While the confirm's items are being written the
 * answer is `writing`, with who and when and no count; once they are, `written`, each count the rows of its outcome,
 * adding up to the file's rows as the contract's `ImportResult` checks (`addsUp`). The rows themselves are
 * `ImportOutcomes`, paged.
 *
 * Who may read it: every member of the import's organization, whatever their role, while the organization's record
 * still holds them (decision 22), as `ImportReview` lets them. The handler does its own check: it reads the import's
 * organization from the import itself, never from the input, and answers anybody else `ImportNotFound`.
 *
 * Registered in `Catalog` and on `CatalogMemberApi` with `ImportBatches`, which writes tables of its own on D1; the
 * Result step still reads today's tables through `ImportView` until it moves to this query, a step of its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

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
import { resultCountsOf } from "./ImportResult.rules.ts"
import { ImportResultStore } from "./ImportResultStore.port.ts"
import { ResultCounts } from "./values/ResultCounts.value.ts"

/**
 * The Result step's numbers for one import: none before a confirm, who and when while its items are written, then what each row came to, counted from what is stored
 *
 * **Details**
 *
 * The Result step's numbers for one import, read back from what is stored.
 *
 * **Gotchas**
 *
 * `NotPermitted` is declared and never answered today: every role may read an import. It is here so that a role rule on
 * this read, if added, changes no client's contract.
 *
 * @category models
 */
export class ImportResultCounts extends Domain.Query(
  "ImportResultCounts",
  {
    input: { importId: ImportKey.annotateKey({ description: "The import whose result is read" }) },
    success: ResultCounts,
    waitsFor: [ImportBatches],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("ImportResultCounts", {
    description:
      "The Result step's numbers for one import: none before a confirm, who and when while its items are written, then what each row came to, counted from what is stored"
  })
) {}

/**
 * The handler of `ImportResultCounts`: it checks the caller against the import, then reads what `ImportBatches`
 * stored. The import's organization comes from the import's own state, and the member record through the kernel's
 * `SessionLookup`, both resolved when the Layer is built.
 *
 * @category layers
 */
export const ImportResultCountsLive = ImportResultCounts.toLayer(
  Effect.gen(function* () {
    const store = yield* ImportResultStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    return Effect.fn("ImportResultCounts.read")(function* ({
      importId
    }): Effect.fn.Return<ResultCounts, ImportNotFound | StorageUnavailable, CurrentActor> {
      const actor = yield* CurrentActor
      const life = yield* imports.get(Import.ref(importId))
      if (!(yield* mayRead({ organization: organizationOf(life), actor, sessions }))) return yield* notThere
      const latest = yield* store.latest({ importId, organizationId: actor.organizationId })
      return resultCountsOf(latest)
    })
  })
)
