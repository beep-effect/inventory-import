/** Fixtures for a signed-in person without an organization. @packageDocumentation */

import { assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"

export const present = <A>(value: A): O.Some<A> => {
  const option = O.some(value)
  assertSome(option, value)
  return option
}

export const account = AccountEmail.decodeOption("member@example.test").pipe(O.getOrThrow)
export const session = SessionView.cases.NoOrganization.make({
  email: present(account),
  organizations: [],
  features: present(SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })),
  error: O.none()
})
