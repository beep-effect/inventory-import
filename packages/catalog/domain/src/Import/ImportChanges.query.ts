/**
 * Every value the organization's imports wrote that differs from its file (the Activity page's Decisions list), asked
 * as a question of the catalog's model: what the file said, what was stored and who decided it, newest first. One
 * answer, not paged: the page counts the list on its tab and searches, sorts and narrows all of it in the browser.
 *
 * **Details**
 *
 * Who may read it: every member, whatever their role, of their own organization. A query's handler does its own check:
 * the organization is the signed-in member's, read from the session and never from the input.
 *
 * Where it reads: today's `importChange`, through `ImportListStore`, with whether a value was taken back worked out
 * from its confirm and its item. `importChange` is written by the Confirm endpoint's own batch, which is no projection,
 * view or stream, so no receipt waits for it: the endpoint answers after its batch. The values of an import with no
 * `importBatch` left are read from the rows `ImportBatches` writes, so `waitsFor` names that projection.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { ImportBatches } from "../Draft/ImportBatches.projection.ts"
import { $I } from "../internal/identity.ts"
import { ImportListStore } from "./ImportListStore.port.ts"

/**
 * Every value the organization's imports wrote that differs from its file, newest first: what the file said, what was stored and who decided it
 *
 * **Details**
 *
 * Asked with a command's receipt as `atLeast`, it waits until `ImportBatches` has handled that command's events, and
 * fails `ConsistencyTimeout` after 10 seconds when it has not, with the command still committed.
 *
 * **Gotchas**
 *
 * The answer holds at most 5,000 values, the newest: the bound of the statement that reads them.
 *
 * @category models
 */
export class ImportChanges extends Domain.Query(
  "ImportChanges",
  {
    success: S.Array(ChangeRecord).annotate({
      description:
        "Every value the organization's imports wrote that differs from its file, newest first, at most 5,000 of them"
    }),
    waitsFor: [ImportBatches],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("ImportChanges", {
    description:
      "Every value the organization's imports wrote that differs from its file, newest first: what the file said, what was stored and who decided it"
  })
) {}

/**
 * The handler of `ImportChanges`: the organization of whoever is signed in, then every value its imports changed.
 *
 * @category layers
 */
export const ImportChangesLive = ImportChanges.toLayer(
  Effect.gen(function* () {
    const lists = yield* ImportListStore
    return Effect.fn("ImportChanges.read")(function* (): Effect.fn.Return<
      ReadonlyArray<ChangeRecord>,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      return yield* lists.changes(OrganizationId.make(actor.organizationId))
    })
  })
)
