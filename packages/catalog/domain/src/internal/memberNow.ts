/**
 * The member record now of a member an event names, for the projections that name a line by its member. Its
 * package's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

const memberIdOf = S.decodeOption(MemberId)
const organizationIdOf = S.decodeOption(OrganizationId)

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
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { memberNow } from "./memberNow.ts"
   *
   * const apply = (sessions: Parameters<typeof memberNow>[0], member: Parameters<typeof memberNow>[1]) => memberNow(member)(sessions)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (member: {
    readonly id: string
    readonly organizationId: string
  }): (sessions: SessionLookupShape) => Effect.Effect<O.Option<Member>, StorageUnavailable>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { memberNow } from "./memberNow.ts"
   *
   * const apply = (sessions: Parameters<typeof memberNow>[0], member: Parameters<typeof memberNow>[1]) => memberNow(sessions, member)
   *
   * typeof apply
   * // => "function"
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
    O.match(O.all({ id: memberIdOf(member.id), organizationId: organizationIdOf(member.organizationId) }), {
      onNone: () => Effect.succeedNone,
      onSome: (ids) => sessions.memberNow(ids)
    })
)
