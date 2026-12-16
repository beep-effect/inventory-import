/**
 * Where the projection applies each {@link MemberRowWrite}: the organization's row and its first admin, a member
 * who joined, a member's role, a member's removal, and the people line each names. Each write carries the place of
 * the event it came from, so a write handed twice is written once: on D1 a marker row keyed by that place, every
 * other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { MemberRowWrite } from "./values/MemberRowWrite.value.ts"

/**
 * What `MemberRowStore` does.
 *
 * @see {@link MemberRowStore} for the service a projection requests
 * @category services
 */
export interface MemberRowStoreShape {
  /**
   * Writes one event's change and the people line it names, at most once by its place.
   *
   * **Details**
   *
   * A founding writes the organization's row and the first admin's member row, and no line. A join writes the
   * member's row with the account's name and an "Added a person" line; a member row already stored under the same id
   * in the organization, linked to no account or to the account added, is adopted (its account, role and standing
   * taken from the event) and gets no new line; the founder's row is adopted the same way. A
   * change of role writes the row's role and a "Changed a role" line; a removal unlinks the row's account, dates its
   * removal, and writes a "Removed a person" line. Every change the record holds writes its line, a row already at the
   * role or already unlinked included; a row already unlinked keeps the date of its first removal.
   *
   * **Gotchas**
   *
   * A role change or removal requires the member's row. For a founding or join, {@link adoptable} rejects a
   * stored row that was removed or linked to another account. Every write except a founding requires an admin row.
   * A failed check stops the write. The projection retries the event and cannot advance for that organization
   * until the row is repaired, so no change is stored without its line.
   */
  readonly write: (write: MemberRowWrite) => Effect.Effect<void, StorageUnavailable>
}

/**
 * Where an organization's people are stored, as `MemberRows` writes them
 *
 * **Details**
 *
 * `write` is handed one event's write at a time, in the order of its organization's events. On D1 it writes one
 * atomic batch, every statement naming that organization, ending with the event's marker.
 *
 * **Gotchas**
 *
 * It fails only when storage is unreachable, which `MemberRows` turns into a defect so the host hands the event again
 * (decision 19). An account that cannot be read for a founding or a join, a stored row linked to another account than
 * the one a founding or a join adds, a member row that is gone for a change of role or a removal, and an id the store cannot make for a line are defects too.
 *
 * @see {@link MemberRowStoreShape.write} for the atomic write contract
 * @category services
 */
export class MemberRowStore extends Context.Service<MemberRowStore, MemberRowStoreShape>()($I.id("MemberRowStore")) {}

/**
 * Stops a write that would adopt a stored row it may not.
 *
 * **Details**
 *
 * An add adopts a stored row only when the row was never removed and is linked to no account or to the account
 * added. Any other stored row is a defect: the write dies, so nothing of it is stored. The memory twin and D1's
 * adapter both ask here, so the two refuse the same rows.
 *
 * @see {@link MemberRowStoreShape.write} for when a write may adopt an existing row
 * @category programs
 */
export const adoptable = Effect.fnUntraced(function* ({
  linked,
  removed,
  account
}: {
  readonly linked: O.Option<UserId>
  readonly removed: boolean
  readonly account: UserId
}): Effect.fn.Return<void> {
  if (O.exists(linked, (held) => held !== account)) {
    return yield* Effect.die(
      Invariant.make({ message: "MemberRowStore.write: the stored row is linked to another account" })
    )
  }
  if (removed) {
    return yield* Effect.die(Invariant.make({ message: "MemberRowStore.write: the stored row was removed" }))
  }
})
