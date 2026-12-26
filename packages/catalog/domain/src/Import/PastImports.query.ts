/**
 * The organization's confirmed imports as the first screen and the Activity page's tab count read them, asked as a
 * question of the catalog's model: the newest 50, last confirmed first, each with how many of its items are stored
 * now, and how many older ones were left out. One answer, not paged: a paged query has no total, and both screens say
 * how many the list left out.
 *
 * **Details**
 *
 * Who may read it: every member, whatever their role, of their own organization. A query's handler does its own check:
 * the organization is the signed-in member's, read from the session and never from the input, so nobody reads another
 * organization's list.
 *
 * Where it reads: today's tables, through `ImportListStore`, the statements `ImportStore.listPast` runs. An import's
 * line and its status are in `importDraft`, which `DraftRows` writes, so `waitsFor` names it. The confirm's own row
 * (`importBatch`) and the items it counts (`item`) are written by the Confirm and Take back endpoints' own batches,
 * which are no projection, view or stream, so no receipt waits for them: those endpoints answer after their batch. An
 * import with no `importBatch` left is read from the row `ImportBatches` writes, so `waitsFor` names that too.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { PastImportList, pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { DraftRows } from "../Draft/DraftRows.projection.ts"
import { ImportBatches } from "../Draft/ImportBatches.projection.ts"
import { $I } from "../internal/identity.ts"
import { ImportListStore } from "./ImportListStore.port.ts"
import { PastImportListQuery } from "./values/PastImportListQuery.value.ts"

/**
 * The organization's confirmed imports, last confirmed first: the newest 50, each with how many of its items are stored now, and how many older ones were left out
 *
 * **Details**
 *
 * Asked with a command's receipt as `atLeast`, it waits until `DraftRows` and `ImportBatches` have handled that
 * command's events, and fails `ConsistencyTimeout` after 10 seconds when they have not, with the command still committed.
 *
 * @category models
 */
export class PastImports extends Domain.Query(
  "PastImports",
  {
    success: PastImportList,
    waitsFor: [DraftRows, ImportBatches],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("PastImports", {
    description:
      "The organization's confirmed imports, last confirmed first: the newest 50, each with how many of its items are stored now, and how many older ones were left out"
  })
) {}

/**
 * The handler of `PastImports`: the organization of whoever is signed in, then its newest confirmed imports and the
 * count of the rest.
 *
 * @category layers
 */
export const PastImportsLive = PastImports.toLayer(
  Effect.gen(function* () {
    const lists = yield* ImportListStore
    return Effect.fn("PastImports.read")(function* (): Effect.fn.Return<
      PastImportList,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const { imports, total } = yield* lists.past(
        PastImportListQuery.make({
          organizationId: OrganizationId.make(actor.organizationId),
          limit: O.some(pastImportsShown)
        })
      )
      return PastImportList.make({ imports, older: Math.max(0, total - imports.length) })
    })
  })
)
