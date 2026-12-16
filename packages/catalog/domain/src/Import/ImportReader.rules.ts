/**
 * Who may read an import: a member of its organization, whatever their role, while the organization's record still
 * holds them (decision 22). The import's view, its review and its acts each ask this one rule, so each refuses the
 * same people: a member of another organization, whoever names an import no file was staged for, and a member removed
 * since their session was read. The member record is read through the kernel's `SessionLookup`, which the caller
 * resolves when its Layer is built and passes in, so the rule asks for no service; `requireReader`, which the import's
 * queries open with, reads the actor from `CurrentActor`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Actor } from "../Actor/Actor.context.ts"
import { CurrentActor } from "../Actor/Actor.context.ts"
import { ImportNotFound, NoImportThere } from "./Import.rejection.ts"
import * as ImportState from "./Import.state.ts"

/**
 * What anybody outside the import's organization reads, and whoever names an import that was never staged.
 *
 * @category constants
 */
export const notThere = ImportNotFound.make({ reason: NoImportThere })

/**
 * The organization an import belongs to: none before a file was staged for it.
 *
 * **Example** (Read the organization from a staged import)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import { organizationOf } from "@inventory/catalog-domain/Import/ImportReader.rules"
 *
 * const staged = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
 * organizationOf(staged) // => O.some("org-1")
 * organizationOf(ImportState.Unstaged.make({})) // => O.none()
 * ```
 *
 * @category getters
 */
export const organizationOf = (state: ImportState.State): O.Option<string> =>
  ImportState.guards.Unstaged(state) ? O.none() : O.some(state.organizationId)

/**
 * Whether the actor may read an import of that organization: the same organization, and still a member of it now.
 *
 * **Example** (Require a current member even when the actor names the organization)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
 * import { Member } from "@inventory/kernel/Member"
 * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
 * import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
 * import { mayRead } from "@inventory/catalog-domain/Import/ImportReader.rules"
 *
 * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
 * const member = Member.make({
 *   id: MemberId.make("ana"), organizationId: OrganizationId.make("org-1"), organizationName: "Workshop",
 *   name: "Ana", role: "editor"
 * })
 * const sessions: SessionLookupShape = {
 *   verdictOf: () => Effect.die("This read checks the member record"),
 *   memberNow: ({ id }) => Effect.succeed(id === member.id ? O.some(member) : O.none()),
 *   operatorOf: () => Effect.succeedNone
 * }
 *
 * Effect.runSync(mayRead({ organization: O.some("org-1"), actor, sessions })) // => true
 * const formerMember = Actor.make({ ...actor, memberId: "former-member" })
 * Effect.runSync(mayRead({ organization: O.some("org-1"), actor: formerMember, sessions })) // => false
 * Effect.runSync(mayRead({ organization: O.some("org-2"), actor, sessions })) // => false
 * ```
 *
 * @category predicates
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

/**
 * The actor, read from `CurrentActor`, when they may read the import: anybody else is answered as for an import that
 * is not there.
 *
 * @category programs
 */
export const requireReader = Effect.fn("ImportReader.requireReader")(function* (read: {
  readonly state: ImportState.State
  readonly sessions: SessionLookupShape
}): Effect.fn.Return<Actor, ImportNotFound | StorageUnavailable, CurrentActor> {
  const actor = yield* CurrentActor
  if (!(yield* mayRead({ organization: organizationOf(read.state), actor, sessions: read.sessions }))) {
    return yield* notThere
  }
  return actor
})
