/**
 * What one event of an organization writes where its people are stored.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { nameUuidOf } from "@beep/text/NameUuid"

import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { OrganizationName } from "../../Organization/values/OrganizationName.value.ts"
import { $I } from "../../internal/identity.ts"

/** Where the event is, and when it was committed: every write carries both. */
const placed = {
  place: WritePlace,
  at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the event was committed" })),
  organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the event is of" }))
}

/**
 * What one event of an organization writes where its people are stored
 *
 * **Details**
 *
 * One case per event `MemberRows` takes. `Founded` writes the organization's row and its first admin's member row;
 * `Joined` a member's row and its "Added a person" line; `RoleChanged` the row's role and its line; `Removed` the
 * row's unlinking and its line. Every case carries its event's place, so a write handed twice is written once, and the
 * commit's time, which the rows and the lines are dated by. It holds ids only: the names a row and a line show are
 * read by the store when it writes.
 *
 * **Example** (A join, read by its case)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { WritePlace } from "@inventory/kernel/EventPlace"
 * import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
 * import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
 *
 * const write = MemberRowWrite.cases.Joined.make({
 *   place: WritePlace.make({ stream: "Organization/org_1", seq: 2 }),
 *   at: DateTime.makeUnsafe(0),
 *   organizationId: OrganizationId.make("org_1"),
 *   memberId: MemberId.make("mem_2"),
 *   account: UserId.make("usr_2"),
 *   role: "editor",
 *   by: MemberId.make("mem_1")
 * })
 *
 * MemberRowWrite.guards.Joined(write) // => true
 * ```
 *
 * @see {@link MemberRowWrite.Encoded} for each write as it is supplied.
 *
 * @category models
 */
export const MemberRowWrite = S.TaggedUnion({
  Founded: {
    ...placed,
    name: OrganizationName.pipe(S.annotateKey({ description: "The name the organization was founded with" })),
    founder: MemberId.pipe(S.annotateKey({ description: "The first admin's member id" })),
    account: UserId.pipe(S.annotateKey({ description: "The account the first admin signs in with" }))
  },
  Joined: {
    ...placed,
    memberId: MemberId.pipe(S.annotateKey({ description: "The member added" })),
    account: UserId.pipe(S.annotateKey({ description: "The account that joined" })),
    role: Role.pipe(S.annotateKey({ description: "The role they joined with" })),
    by: MemberId.pipe(S.annotateKey({ description: "The admin who added them" }))
  },
  RoleChanged: {
    ...placed,
    memberId: MemberId.pipe(S.annotateKey({ description: "The member whose role changed" })),
    from: Role.pipe(S.annotateKey({ description: "Their role before" })),
    to: Role.pipe(S.annotateKey({ description: "Their role after" })),
    by: MemberId.pipe(S.annotateKey({ description: "The admin who changed it" }))
  },
  Removed: {
    ...placed,
    memberId: MemberId.pipe(S.annotateKey({ description: "The member removed" })),
    role: Role.pipe(S.annotateKey({ description: "The role they held when removed" })),
    by: MemberId.pipe(S.annotateKey({ description: "The admin who removed them" }))
  }
}).pipe(
  $I.annotate("MemberRowWrite", { description: "What one event of an organization writes where its people are stored" })
)
export type MemberRowWrite = typeof MemberRowWrite.Type
export declare namespace MemberRowWrite {
  /**
   * The `MemberRowWrite` shape as it is encoded.
   *
   * @see {@link MemberRowWrite} for the schema that reads this input.
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Founded"
        readonly place: WritePlace.Encoded
        readonly at: DateTime.Utc
        readonly organizationId: string
        readonly name: OrganizationName.Encoded
        readonly founder: string
        readonly account: string
      }
    | {
        readonly _tag: "Joined"
        readonly place: WritePlace.Encoded
        readonly at: DateTime.Utc
        readonly organizationId: string
        readonly memberId: string
        readonly account: string
        readonly role: Role.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "RoleChanged"
        readonly place: WritePlace.Encoded
        readonly at: DateTime.Utc
        readonly organizationId: string
        readonly memberId: string
        readonly from: Role.Encoded
        readonly to: Role.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "Removed"
        readonly place: WritePlace.Encoded
        readonly at: DateTime.Utc
        readonly organizationId: string
        readonly memberId: string
        readonly role: Role.Encoded
        readonly by: string
      }
}

/**
 * The id of the activity line a write adds: a name-based UUID of `MemberRows` and its event's place, so the line of
 * an event handed twice has the same id.
 *
 * **When to use**
 *
 * Where a store writes the line of a join, a change of role or a removal; `None` only when no digest is available.
 *
 * **Example** (The same place, the same id)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { WritePlace } from "@inventory/kernel/EventPlace"
 * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
 * import { lineIdOf, MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
 *
 * const removed = MemberRowWrite.cases.Removed.make({
 *   place: WritePlace.make({ stream: "Organization/prairie", seq: 4 }),
 *   at: DateTime.makeUnsafe("2026-12-16T09:00:00Z"),
 *   organizationId: OrganizationId.make("prairie"),
 *   memberId: MemberId.make("cy"),
 *   role: "editor",
 *   by: MemberId.make("ana")
 * })
 * O.getOrThrow(lineIdOf(removed)) === O.getOrThrow(lineIdOf(removed)) // => true
 * ```
 *
 * @see {@link nameUuidOf} for how the same event place yields a stable activity ID
 * @category constructors
 */
export const lineIdOf = (write: MemberRowWrite): O.Option<ActivityId> =>
  O.map(nameUuidOf(`MemberRows:${write.place.stream}:${write.place.seq}`), (id) => ActivityId.make(id))
