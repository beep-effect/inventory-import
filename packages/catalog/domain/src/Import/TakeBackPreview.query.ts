/**
 * What the Result step says before Take back is pressed: what a take-back of every confirm still in force would do now,
 * asked as a question of the catalog's model. The items it would remove and put back, the changed items it would keep
 * (20 by name, all counted, and counted apart as the take-back's command carries them), and the items earlier
 * take-backs kept, with the confirms in force. One answer, not paged.
 *
 * **Details**
 *
 * Who may read it: every member of the import's organization, whatever their role, while the organization's record
 * still holds them (decision 22), the one rule `ImportReview` and `ImportStatus` ask. A query's handler does its own
 * check: it reads the import's organization from the import itself, never from the input, and anybody else is answered
 * `ImportNotFound`, the same for another organization's import and for one never staged.
 *
 * It reads through `TakeBackPreviewStore` what the two projections `waitsFor` names wrote: `ItemRows` (the items, and the
 * copies their replaces put aside) and `ImportBatches` (the confirms, and what their take-backs did). An edit goes through
 * the `Item` aggregate, so an item it changed counts as changed once `ItemRows` has written it. `Catalog` registers both,
 * lists this query and serves it on `CatalogMemberApi`; the import's view reads the same store.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { ImportBatches } from "../Draft/ImportBatches.projection.ts"
import { ItemRows } from "../Item/ItemRows.projection.ts"
import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Import } from "./Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "./Import.rejection.ts"
import { requireReader } from "./ImportReader.rules.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import { StoredTakeBackPreview } from "./values/StoredTakeBackPreview.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"

/** What the store read of an import: with no confirm of it read, the preview of nothing. */
class Answered extends S.Opaque<Answered, { readonly brand: unique symbol }>()(
  S.Struct({
    preview: TakeBackPreviewRead.pipe(
      S.annotateKey({ description: "What a take-back would do now; nothing where the model holds no confirm" }),
      S.withConstructorDefault(Effect.sync(TakeBackPreviewRead.nothing))
    )
  }).pipe($I.annotate("Answered", { description: "What the store read of an import's take-back" }))
) {}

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
      const actor = yield* requireReader({ state: yield* imports.get(Import.ref(importId)), sessions })
      const read = yield* store.preview(importId, OrganizationId.make(actor.organizationId))
      const { preview } = Answered.make(R.getSomes({ preview: StoredTakeBackPreview.shown(read) }))
      return TakeBackPreviewRead.make(preview)
    })
  })
)
