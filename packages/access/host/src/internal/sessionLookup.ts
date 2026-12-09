/**
 * The member-now half of the kernel's `SessionLookup`. Each lookup judges a session its own way; whether a member is
 * still in their organization is always the directory's answer, so the live lookup and its test twin cannot disagree
 * on it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * A lookup's `memberNow`: the member as the directory holds them now, or none once they have left.
 *
 * **When to use**
 *
 * In the layer of a session lookup, beside its own `verdictOf`.
 *
 * @category constructors
 */
export const memberNowOf = (directory: MemberDirectoryShape): SessionLookupShape["memberNow"] =>
  Effect.fn("SessionLookup.memberNow")(function* (
    member: Pick<Member, "id" | "organizationId">
  ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
    return yield* directory.stillIn(member)
  })
