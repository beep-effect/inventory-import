/**
 * Who a request acts as, and the session answer the browser asks for once per page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { NoOrganization, Ready, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { MemberDirectory } from "./MemberDirectory.port.ts"
import type { SignedInUser } from "./values/SignedInUser.value.ts"

/**
 * The member a request acts as, or {@link NotSignedIn} with what to do: sign in, or join an organization. The
 * identity middleware's rule.
 *
 * @see {@link sessionState} for how the browser distinguishes a signed-out user from one without an organization
 * @category programs
 */
export const actorOf = Effect.fnUntraced(function* (
  user: O.Option<SignedInUser>
): Effect.fn.Return<Member, NotSignedIn | StorageUnavailable, MemberDirectory> {
  if (O.isNone(user)) return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
  const directory = yield* MemberDirectory
  const member = yield* directory.actorFor(user.value)
  if (O.isNone(member)) {
    const chose = O.isSome(user.value.active)
    return yield* NotSignedIn.make({
      detail: chose ? AccessReason.cases.MembershipEnded.make({}) : AccessReason.cases.NoOrganization.make({})
    })
  }
  return member.value
})

/**
 * The session as the browser needs it, in one answer: the same membership rule as {@link actorOf}, never a failure.
 *
 * @see {@link SessionState} for the three states the browser can receive
 * @category programs
 */
export const sessionState = Effect.fnUntraced(function* (asked: {
  readonly user: O.Option<SignedInUser>
  readonly impersonatorName: O.Option<string>
  readonly features: SignInFeatures
}): Effect.fn.Return<SessionState, StorageUnavailable, MemberDirectory> {
  if (O.isNone(asked.user)) {
    return SignedOut.make({ features: asked.features })
  }
  const directory = yield* MemberDirectory
  const organizations = yield* directory.organizationsOf(asked.user.value.userId)
  const actor = yield* directory.actorFor(asked.user.value)
  const signedIn = {
    email: asked.user.value.email,
    impersonatorName: asked.impersonatorName,
    organizations,
    features: asked.features
  }
  return O.isSome(actor) ? Ready.make({ ...signedIn, actor: actor.value }) : NoOrganization.make(signedIn)
})

/**
 * Every member of the actor's organization. Any member may read it.
 *
 * @see {@link CurrentActor} for the membership that scopes this list
 * @category programs
 */
export const membersOfActor = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<Member>,
  StorageUnavailable,
  CurrentActor | MemberDirectory
> {
  const actor = yield* CurrentActor
  const directory = yield* MemberDirectory
  return yield* directory.inOrganization(actor.organizationId)
})
