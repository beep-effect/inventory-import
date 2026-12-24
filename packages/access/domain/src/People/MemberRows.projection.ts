/**
 * The stored people of each organization, written from the organization's own events: its row and its first admin on
 * the founding, a member's row and its "Added a person" line on a join, the row's role and its line on a change of
 * role, the row's unlinking and its line on a removal. Keyed by the organization, so one organization's events are
 * written in their order. Delivery is at least once, so every write carries its event's {@link WritePlace} and
 * {@link MemberRowStore} writes each place once. A projection never sends a command, so running it again over
 * the history (a new `version`) acts on nothing but the store.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { WritePlace } from "@inventory/kernel/EventPlace"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { Organization } from "../Organization/Organization.aggregate.ts"
import * as JoinCounted from "../Organization/events/JoinCounted.event.ts"
import * as LeaveCounted from "../Organization/events/LeaveCounted.event.ts"
import { OrganizationEvent } from "../Organization/events/OrganizationEvent.union.ts"
import * as OrganizationFounded from "../Organization/events/OrganizationFounded.event.ts"
import * as RoleChangeCounted from "../Organization/events/RoleChangeCounted.event.ts"
import { $I } from "../internal/identity.ts"
import { MemberRowStore } from "./MemberRowStore.port.ts"
import { MemberRowWrite } from "./values/MemberRowWrite.value.ts"

/**
 * Each organization's stored people, its row and its people lines, written from the organization's events
 *
 * **Details**
 *
 * It reads the organization's four events only: each carries the ids its write needs (the founder and their account,
 * the account that joined), so one source keeps a key's writes in the order they were decided. A member's own events
 * are not read.
 *
 * **Gotchas**
 *
 * A founding writes no Activity line. A member's name is copied into their row when they join and never refreshed;
 * a line names the people as they are called when it is written.
 *
 * @see {@link OrganizationEvent} for the events that update member rows
 * @category models
 */
export class MemberRows extends Domain.Projection(
  "MemberRows",
  {
    from: [Organization],
    key: Organization,
    on: [OrganizationFounded.Event, JoinCounted.Event, RoleChangeCounted.Event, LeaveCounted.Event]
  },
  $I.named("MemberRows", {
    description:
      "Each organization's stored people, its row and its people lines, written from the organization's events"
  })
) {}

/**
 * One input of `MemberRows`: an organization's event, the organization it is keyed by, and its place.
 *
 * @see {@link MemberRows} for the projection that receives this input
 * @category models
 */
export type MemberRowsInput = Projection.InputOf<typeof MemberRows>

/**
 * What one input writes: the event read as it says, with the organization from its key, and the place and the
 * commit's time from the envelope.
 *
 * @see {@link MemberRowWrite} for the storage operations produced from one event
 * @category converting
 */
export const writeOf = (input: MemberRowsInput): MemberRowWrite => {
  const placed = {
    place: WritePlace.make({ stream: input.envelope.stream, seq: input.envelope.seq }),
    at: input.envelope.at,
    organizationId: input.key.id
  }
  return OrganizationEvent.match(input.event, {
    OrganizationFounded: (e) =>
      MemberRowWrite.cases.Founded.make({ ...placed, name: e.name, founder: e.founder, account: e.account }),
    JoinCounted: (e) =>
      MemberRowWrite.cases.Joined.make({ ...placed, memberId: e.memberId, account: e.userId, role: e.role, by: e.by }),
    RoleChangeCounted: (e) =>
      MemberRowWrite.cases.RoleChanged.make({ ...placed, memberId: e.memberId, from: e.from, to: e.to, by: e.by }),
    LeaveCounted: (e) => MemberRowWrite.cases.Removed.make({ ...placed, memberId: e.memberId, role: e.role, by: e.by })
  })
}

/**
 * {@link MemberRows} writes each input through {@link MemberRowStore} in order within each organization.
 *
 * **Details**
 *
 * Version 1: the model starts empty, so the first run writes nothing it has not been given. Raise it only after a
 * migration has emptied the rows it writes and its markers together: a replay over kept markers writes nothing.
 * Batches hold one input: a people backlog of one organization is a few events, and each write reads the names it
 * shows before its own batch.
 *
 * @see {@link writeOf} for how a projection input becomes a store write
 * @category layers
 */
export const MemberRowsLive = MemberRows.toLayer(
  Effect.gen(function* () {
    const store = yield* MemberRowStore
    const write = Effect.fn("MemberRows.write")(function* (
      batch: ReadonlyArray<MemberRowsInput>
    ): Effect.fn.Return<void, StorageUnavailable> {
      yield* Effect.forEach(batch, (input) => store.write(writeOf(input)), { concurrency: 1, discard: true })
    }, storageInBackground)
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write, rewrite: () => Effect.void }
  }),
  { version: 1, batch: { size: 1 } }
)
