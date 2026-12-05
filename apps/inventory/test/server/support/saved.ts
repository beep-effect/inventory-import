/**
 * A person's decisions stored on an open import, written to the import store as the old row save wrote them. The
 * screen no longer saves a row over HTTP; a test that needs a colleague's decision stored before a confirm writes it
 * here, and reads back the revision the draft is then at.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** Stores `set` and `clear` on the import as `who`'s decisions, and answers the draft's revision after it. */
export const savedBy = Effect.fnUntraced(function* (input: {
  readonly who: Member
  readonly id: ImportId
  readonly set: SavedDecisions
  readonly clear: ReadonlyArray<string>
}): Effect.fn.Return<number, StorageUnavailable | Cause.NoSuchElementError, ImportStore> {
  const store = yield* ImportStore
  const draft = yield* Effect.flatMap(store.find(input.id, input.who.organizationId), Effect.fromOption)
  yield* store.decide(
    draft,
    input.who,
    DecisionDelta.make({ set: input.set, clear: input.clear }),
    noItemsRead,
    O.none()
  )
  const after = yield* Effect.flatMap(store.find(input.id, input.who.organizationId), Effect.fromOption)
  return after.revision
})
