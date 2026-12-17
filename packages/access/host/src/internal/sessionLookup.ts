/**
 * {@link memberNowOf} supplies the `memberNow` part of {@link SessionLookupShape}. The live lookup and its test
 * twin judge sessions separately but both use {@link MemberDirectoryShape} to check current membership.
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
 * Builds the `memberNow` operation of {@link SessionLookupShape} from {@link MemberDirectoryShape}. It returns
 * the current member or none once they have left.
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
