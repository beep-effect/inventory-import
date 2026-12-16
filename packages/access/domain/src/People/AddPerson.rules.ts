/**
 * The {@link AddPersonProblem} cases a person sees when an add writes no membership.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { AddPersonProblem } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { roleWithArticle } from "@inventory/kernel/Role"
import type { DisplayName } from "@inventory/kernel/Text"

/**
 * Nobody has signed up with the email. It is named as the lookup read it: trimmed and lower-cased.
 *
 * @category constructors
 */
export const noAccount = (email: AccountEmail): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "NoAccount",
    problem: Redacted.make(`Nobody has signed up with ${Redacted.value(email)} yet.`),
    todo: "Ask them to create an account, then add them here."
  })

/**
 * The account is already a member, with another role than the one asked for.
 *
 * @category constructors
 */
export const alreadyMember = (found: {
  readonly name: DisplayName
  readonly existing: O.Option<Pick<Person, "role">>
  readonly organization: DisplayName
}): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "AlreadyMember",
    problem: found.existing.pipe(
      O.match({
        onNone: () => `${found.name} is already in ${found.organization}.`,
        onSome: (person) => `${found.name} is already in ${found.organization} as ${roleWithArticle(person.role)}.`
      }),
      Redacted.make
    ),
    todo: "Change their role in the list instead."
  })

/**
 * Another admin had just added the account, and that member was removed before this add was sent again under their
 * id: nothing is added, and the admin decides whether to add them again, which makes a member of them afresh.
 *
 * @category constructors
 */
export const removedMeanwhile = (name: DisplayName): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "RemovedMeanwhile",
    problem: Redacted.make(`${name} was removed a moment ago.`),
    todo: "Add them again?"
  })
