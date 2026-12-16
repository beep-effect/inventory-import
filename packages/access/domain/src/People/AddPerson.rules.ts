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
  readonly existing: O.Option<Person>
  readonly organization: DisplayName
}): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "AlreadyMember",
    problem: found.existing.pipe(
      O.match({
        onNone: () => `${found.name} is already in ${found.organization}.`,
        onSome: (person) =>
          `${found.name} is already in ${found.organization} as ${person.role === "viewer" ? "a" : "an"} ${person.role}.`
      }),
      Redacted.make
    ),
    todo: "Change their role in the list instead."
  })
