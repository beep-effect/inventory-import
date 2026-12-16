/**
 * The member record now of a member an event names, for the projections that name a line by its member. Its
 * package's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * The member record `sessions` holds now for `member`, or none. An event's ids are the actor's, which the model only
 * bounds (the prover does not read a pattern, `ImportKey` says why); an id the kernel's pattern refuses is no
 * member's, so it finds none, as an id of a member since removed does.
 *
 * @category programs
 */
export const memberNow: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Find the current member through the session lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Member } from "@inventory/kernel/Member"
   * import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
   * import { memberNow } from "./memberNow.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
   * const sessions: SessionLookupShape = {
   *   verdictOf: () => Effect.die("This read uses the member record"),
   *   memberNow: (member) => Effect.succeed(member.id === actor.id ? O.some(actor) : O.none()),
   *   operatorOf: () => Effect.succeedNone
   * }
   * const after = Effect.runSync(memberNow({ id: actor.id, organizationId })(sessions))
   *
   * O.isSome(after) && after.value.name // => "Ana"
   * ```
   */
  (member: {
    readonly id: string
    readonly organizationId: string
  }): (sessions: SessionLookupShape) => Effect.Effect<O.Option<Member>, StorageUnavailable>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Find the current member through the session lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   * import { Member } from "@inventory/kernel/Member"
   * import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
   * import { memberNow } from "./memberNow.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const actor = Member.make({ id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor" })
   * const sessions: SessionLookupShape = {
   *   verdictOf: () => Effect.die("This read uses the member record"),
   *   memberNow: (member) => Effect.succeed(member.id === actor.id ? O.some(actor) : O.none()),
   *   operatorOf: () => Effect.succeedNone
   * }
   * const after = Effect.runSync(memberNow(sessions, { id: actor.id, organizationId }))
   *
   * O.isSome(after) && after.value.name // => "Ana"
   * ```
   */
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<O.Option<Member>, StorageUnavailable>
} = dual(
  2,
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<O.Option<Member>, StorageUnavailable> =>
    O.match(
      O.all({
        id: MemberId.decodeOption(member.id),
        organizationId: OrganizationId.decodeOption(member.organizationId)
      }),
      {
        onNone: () => Effect.succeedNone,
        onSome: (ids) => sessions.memberNow(ids)
      }
    )
)
