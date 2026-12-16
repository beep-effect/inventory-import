/**
 * {@link keepsAnAdmin} checks that a sign-in remains possible for an admin. The D1 store asserts the same condition
 * inside the statement that writes, because two admins demoting each other at the same moment are only refused
 * there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import type { DisplayName, Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"

/**
 * A member's role and whether they can sign in
 *
 * **Details**
 *
 * {@link keepsAnAdmin} checks the member’s identity, role and ability to sign in through a linked account.
 *
 * @see {@link AdminCandidate.Encoded} for the role and sign-in eligibility used in the last-admin check
 * @category models
 */
export class AdminCandidate extends S.Opaque<AdminCandidate, { readonly brand: unique symbol }>()(
  S.Struct({ memberId: MemberId, role: Role, linked: S.Boolean }).pipe(
    $I.annotate("AdminCandidate", { description: "A member's role and whether they can sign in" })
  )
) {}

export declare namespace AdminCandidate {
  /**
   * The member and sign-in eligibility used to check whether an administrator remains.
   *
   * @see {@link AdminCandidate} for the schema that checks a potential administrator
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly linked: boolean
  }
}

/**
 * True when the organization still has an admin who can sign in after `member` takes the role `next` (none: after
 * they are removed). Each {@link AdminCandidate} supplies a role and sign-in eligibility. A member who is not an
 * admin now can always change or go.
 *
 * **Example** (The only admin cannot step down)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { AdminCandidate, keepsAnAdmin } from "@inventory/access-domain/People/LastAdmin.rules"
 * import { MemberId } from "@inventory/kernel/Ids"
 *
 * const dana = MemberId.make("mem_dana")
 * const candidate = AdminCandidate.make({ memberId: dana, role: "admin", linked: true })
 * keepsAnAdmin({ members: [candidate], member: dana, next: O.some("editor") }) // false
 * ```
 *
 * @see {@link lastAdminSentence} for the refusal shown when the change would leave no admin
 * @category predicates
 */
export const keepsAnAdmin = (change: {
  readonly members: ReadonlyArray<AdminCandidate>
  readonly member: MemberId
  readonly next: O.Option<Role>
}): boolean => {
  const now = A.findFirst(change.members, (candidate) => candidate.memberId === change.member)
  if (O.isNone(now) || now.value.role !== "admin") return true
  if (O.isSome(change.next) && change.next.value === "admin") return true
  return A.some(
    change.members,
    (candidate) => candidate.memberId !== change.member && candidate.role === "admin" && candidate.linked
  )
}

/**
 * The sentence for a change that would leave the organization with no admin.
 *
 * @see {@link keepsAnAdmin} for the check behind this refusal
 * @category formatting
 */
export const lastAdminSentence = (who: {
  readonly person: DisplayName
  readonly organization: DisplayName
}): Sentence => `${who.person} is the only admin of ${who.organization}. Make someone else an admin first.`

/**
 * The sentence for a member the address names who is not in the organization.
 *
 * @category constants
 */
export const personNotFoundSentence: Sentence = "That person is not a member of your organization."
