/**
 * What the Result step says before Take back is pressed: what a take-back of every confirm still in force would do now,
 * asked as a question of the catalog's model. The items it would remove and put back, the changed items it would keep
 * (20 by name, all counted, and counted apart as the take-back's command carries them), and the items earlier
 * take-backs kept. One answer, not paged. Whether anything is left to take back is not here: it is the import's own
 * standing count, which `ImportStatus` follows.
 *
 * **Details**
 *
 * Who may read it: every member of the import's organization, whatever their role, while the organization's record
 * still holds them (decision 22), the one rule `ImportReview` and `ImportStatus` ask. A query's handler does its own
 * check: it reads the import's organization from the import itself, never from the input, and anybody else is answered
 * `ImportNotFound`, the same for another organization's import and for one never staged.
 *
 * Where it reads until move 4: today's tables, through `TakeBackPreviewStore`, the statements `ImportStore`'s
 * `takeBackState` and `takeBackCounts` run. An edit on today's Items page writes today's `item`, not the `Item`
 * aggregate (`EditItem` is move 4), so "changed" is read from `item`, which keeps the person's answer right. `waitsFor`
 * names the two projections that will write what it reads once they are cut over: `ItemRows` (the items) and
 * `ImportBatches` (the confirms in force). Both are registered in `Catalog`, which lists this query and serves it on
 * `CatalogMemberApi`; the Result step does not read it yet.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { ImportBatches } from "../Draft/ImportBatches.projection.ts"
import { ItemRows } from "../Item/ItemRows.projection.ts"
import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Import } from "./Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "./Import.rejection.ts"
import { mayRead, notThere, organizationOf } from "./ImportReader.rules.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"

/**
 * What taking an import back would do now: the items it removes and puts back, the changed items it keeps, named and counted, and the items earlier take-backs kept
 *
 * **Details**
 *
 * What a take-back of one import would do now, as a member's Result step asks it.
 *
 * Asked with a command's receipt as `atLeast`, it waits until `ItemRows` and `ImportBatches` have handled that
 * command's events, and fails `ConsistencyTimeout` after 10 seconds when they have not, with the command still
 * committed.
 *
 * **Gotchas**
 *
 * `NotPermitted` is declared and never answered today: every role may read an import, as with `ImportReview`. It is
 * here so that a role rule on this read, if added, changes no client's contract.
 *
 * @category models
 */
export class TakeBackPreview extends Domain.Query(
  "TakeBackPreview",
  {
    input: { importId: ImportKey },
    success: TakeBackPreviewRead,
    waitsFor: [ItemRows, ImportBatches],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("TakeBackPreview", {
    description:
      "What taking an import back would do now: the items it removes and puts back, the changed items it keeps, named and counted, and the items earlier take-backs kept"
  })
) {}

/**
 * The handler of `TakeBackPreview`: it checks the caller against the import, then reads what a take-back would do. The
 * import's organization comes from the import's own state, read as of its latest commit, and the member record through
 * the kernel's `SessionLookup`, both resolved when the Layer is built.
 *
 * @category layers
 */
export const TakeBackPreviewLive = TakeBackPreview.toLayer(
  Effect.gen(function* () {
    const store = yield* TakeBackPreviewStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    return Effect.fn("TakeBackPreview.read")(function* ({
      importId
    }): Effect.fn.Return<TakeBackPreviewRead, ImportNotFound | StorageUnavailable, CurrentActor> {
      const actor = yield* CurrentActor
      const life = yield* imports.get(Import.ref(importId))
      if (!(yield* mayRead({ organization: organizationOf(life), actor, sessions }))) return yield* notThere
      return yield* store.preview(importId, OrganizationId.make(actor.organizationId))
    })
  })
)
