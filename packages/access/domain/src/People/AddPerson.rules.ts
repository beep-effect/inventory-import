/**
 * The problems a person sees when an add writes no membership.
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
 * Nobody has signed up with the email. It is named as the lookup read it: trimmed and lower-cased. The one place the
 * sentence opens the email (decision "the add-person sentence names the email as a listed opening"): the person sees
 * which email was looked up, and the problem goes to the screen as data, never into a log.
 *
 * @category rules
 */
export const noAccount = (email: AccountEmail): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "noAccount",
    problem: `Nobody has signed up with ${Redacted.value(email)} yet.`,
    todo: "Ask them to create an account, then add them here."
  })

/**
 * The account is already a member, with another role than the one asked for.
 *
 * @category rules
 */
export const alreadyMember = (found: {
  readonly name: DisplayName
  readonly existing: O.Option<Person>
  readonly organization: DisplayName
}): AddPersonProblem =>
  AddPersonProblem.make({
    kind: "alreadyMember",
    problem: O.match(found.existing, {
      onNone: () => `${found.name} is already in ${found.organization}.`,
      onSome: (person) =>
        `${found.name} is already in ${found.organization} as ${person.role === "viewer" ? "a" : "an"} ${person.role}.`
    }),
    todo: "Change their role in the list instead."
  })
