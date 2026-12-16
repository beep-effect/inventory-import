/** Shared wording for Access membership command refusals.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"

import { lastAdminSentence, personNotFoundSentence } from "./LastAdmin.rules.ts"
import * as Membership from "./Membership.rejection.ts"

const MemberActRefusal = S.Union([
  Membership.NotPermitted,
  Membership.OperatorNotPermitted,
  Membership.PersonNotFound,
  Membership.LastAdmin
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * A sender the record no longer holds as an admin, in the record's words: the role they hold now, or that they are no
 * longer a member. The session said admin, so today's words would name a role they no longer have.
 *
 * @category programs
 */
export const notPermittedNow: {
  /** Data-last. The sender first, for the handler of a refusal a pipeline caught. */
  (actor: Member): (refusal: Membership.NotPermitted) => Effect.Effect<never, Forbidden>
  /** Data-first. The refusal and the sender it was given to. */
  (refusal: Membership.NotPermitted, actor: Member): Effect.Effect<never, Forbidden>
} = dual(2, (refusal: Membership.NotPermitted, actor: Member): Effect.Effect<never, Forbidden> =>
  Effect.fail(
    Forbidden.make({
      detail: O.match(Role.decodeUnknownOption(refusal.held), {
        onNone: () => AccessReason.cases.LeftNow.make({ organization: actor.organizationName }),
        onSome: (held) => AccessReason.cases.RoleNow.make({ held, organization: actor.organizationName })
      }),
      required: refusal.required
    })
  )
)

/** An operator refused by the model, in today's words for it.
 *
 * @category programs
 */
export const operatorRefused = (actor: Member): Effect.Effect<never, Forbidden> =>
  Effect.fail(
    Forbidden.make({
      detail: AccessReason.cases.OperatorMembership.make({ organization: actor.organizationName }),
      required: "admin"
    })
  )

/** Names the missing row in the same words on both People transports.
 *
 * @category constructors
 */
export const missingPersonError = () => PersonNotFound.make({ reason: personNotFoundSentence })

/** Names the person and organization when the only admin would leave that role.
 *
 * @category constructors
 */
export const lastAdminError = (who: { readonly person: string; readonly organization: string }) =>
  LastAdmin.make({ reason: lastAdminSentence(who) })

/** Translate shared model refusals into the People errors the site and screen already display.
 *
 * @category programs
 */
export const sayMemberActRefusal =
  (scope: { readonly actor: Member; readonly person: Person }) =>
  <A, E, R>(send: Effect.Effect<A, E, R>) =>
    Effect.catchIf(
      send,
      (error): error is Extract<E, Membership.MembershipRefusal | Membership.LastAdmin> => MemberActRefusal.is(error),
      (refusal) =>
        MemberActRefusal.match(refusal, {
          NotPermitted: notPermittedNow(scope.actor),
          OperatorNotPermitted: () => operatorRefused(scope.actor),
          PersonNotFound: () => Effect.fail(missingPersonError()),
          LastAdmin: () =>
            Effect.fail(lastAdminError({ person: scope.person.name, organization: scope.actor.organizationName }))
        })
    )
