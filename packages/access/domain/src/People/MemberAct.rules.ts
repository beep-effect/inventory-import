/**
 * {@link sayMemberActRefusal} says the access model's membership refusals in the site's words.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { LastAdmin, OrganizationNotSetUp, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { lastAdminSentence, organizationNotSetUpSentence, personNotFoundSentence } from "./LastAdmin.rules.ts"
import * as Membership from "./Membership.rejection.ts"

const MemberActRefusal = S.Union([
  Membership.NotPermitted,
  Membership.OperatorNotPermitted,
  Membership.OrganizationNotFounded,
  Membership.PersonNotFound,
  Membership.LastAdmin
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * Turns {@link Membership.NotPermitted} into a {@link Forbidden} that names the sender's current role or says
 * they have left. The session still lists them as an admin.
 *
 * @category programs
 */
export const notPermittedNow =
  (actor: Member) =>
  (refusal: Membership.NotPermitted): Effect.Effect<never, Forbidden> =>
    Effect.fail(
      Forbidden.make({
        detail: O.match(Role.decodeUnknownOption(refusal.held), {
          onNone: () => AccessReason.cases.LeftNow.make({ organization: actor.organizationName }),
          onSome: (held) => AccessReason.cases.RoleNow.make({ held, organization: actor.organizationName })
        }),
        required: refusal.required
      })
    )

/** Translates {@link Membership.OperatorNotPermitted} into a {@link Forbidden} naming the organization.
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

/** Uses {@link personNotFoundSentence} for the {@link PersonNotFound} error.
 *
 * @category constructors
 */
export const missingPersonError = () => PersonNotFound.make({ reason: personNotFoundSentence })

/** Builds a {@link LastAdmin} error with {@link lastAdminSentence} naming the person and organization.
 *
 * @category constructors
 */
export const lastAdminError = (who: { readonly person: string; readonly organization: string }) =>
  LastAdmin.make({ reason: lastAdminSentence(who) })

/** Uses {@link organizationNotSetUpSentence} for the {@link OrganizationNotSetUp} error.
 *
 * @category constructors
 */
export const notSetUpError = () => OrganizationNotSetUp.make({ reason: organizationNotSetUpSentence })

/**
 * A refusal the model's record makes that the page ruled out before it offered the change (a new member id the record
 * says is not there): logged, and answered as {@link StorageUnavailable}, since nothing is known to be wrong with the
 * person named.
 *
 * @category programs
 */
export const recordsDisagree = (step: string): Effect.Effect<never, StorageUnavailable> =>
  Effect.logWarning("The access model refused a people act the page had offered").pipe(
    Effect.annotateLogs("app.step", step),
    Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Write" })))
  )

/** Translates {@link Membership.MembershipRefusal} and {@link Membership.LastAdmin} for the site and screen.
 * {@link notPermittedNow} and {@link operatorRefused} explain denied access. {@link missingPersonError} and
 * {@link lastAdminError} explain a missing member or the loss of the last admin. An organization nobody has set up is
 * {@link notSetUpError}: the person named is not said to be missing.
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
          OrganizationNotFounded: () => Effect.fail(notSetUpError()),
          PersonNotFound: () => Effect.fail(missingPersonError()),
          LastAdmin: () =>
            Effect.fail(lastAdminError({ person: scope.person.name, organization: scope.actor.organizationName }))
        })
    )
