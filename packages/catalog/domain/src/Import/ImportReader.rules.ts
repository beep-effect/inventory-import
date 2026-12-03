/**
 * Who may read an import: a member of its organization, whatever their role, while the organization's record still
 * holds them (decision 22). The import's view, its review and its acts each ask this one rule, so each refuses the
 * same people: a member of another organization, whoever names an import no file was staged for, and a member removed
 * since their session was read. The member record is read through the kernel's `SessionLookup`, which the caller
 * resolves when its Layer is built and passes in, so the rule asks for no service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Actor } from "../Actor/Actor.context.ts"
import { ImportNotFound, NoImportThere } from "./Import.rejection.ts"
import * as ImportState from "./Import.state.ts"

/**
 * What anybody outside the import's organization reads, and whoever names an import that was never staged.
 *
 * @category constructors
 * @since 0.0.0
 */
export const notThere = ImportNotFound.make({ reason: NoImportThere })

/**
 * The organization an import belongs to: none before a file was staged for it.
 *
 * @category getters
 * @example organizationOf(stagedState) // O.some("org_prairie")
 * @since 0.0.0
 */
export const organizationOf = (state: ImportState.State): O.Option<string> =>
  ImportState.guards.Unstaged(state) ? O.none() : O.some(state.organizationId)

/**
 * Whether the actor may read an import of that organization: the same organization, and still a member of it now.
 *
 * @category predicates
 * @example mayRead({ organization: O.some("org_prairie"), actor, sessions }) // true for a member of org_prairie
 * @since 0.0.0
 */
export const mayRead = Effect.fn("ImportReader.mayRead")(function* (read: {
  readonly organization: O.Option<string>
  readonly actor: Actor
  readonly sessions: SessionLookupShape
}): Effect.fn.Return<boolean, StorageUnavailable> {
  const { actor } = read
  if (!O.exists(read.organization, (id) => id === actor.organizationId)) return false
  const stillIn = yield* read.sessions.memberNow({
    id: MemberId.make(actor.memberId),
    organizationId: OrganizationId.make(actor.organizationId)
  })
  return O.isSome(stillIn)
})
