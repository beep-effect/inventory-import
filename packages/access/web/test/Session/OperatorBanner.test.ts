/**
 * {@link OperatorBanner} belongs only to marked sessions, including those in the {@link NoOrganization}
 * state before an organization is chosen.
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import type { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { NoOrganization, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OperatorBanner } from "@inventory/access-web/Session/OperatorBanner.component"
import { session } from "@inventory/access-web/Session/Session.atoms"

const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
const account = { features, email: O.getOrThrow(AccountEmail.decodeOption("dana@example.test")), organizations: [] }

const render = (state: SessionState) => {
  const registry = AtomRegistry.make({ initialValues: [[session, AsyncResult.success(state)]] })
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(OperatorBanner))
  )
  registry.dispose()
  return markup
}

it("shows Stop and the account being used only on a marked session", () => {
  expect(render(SignedOut.make({ features }))).toBe("")
  expect(render(NoOrganization.make(account))).toBe("")
  const banner = render(NoOrganization.make({ ...account, impersonatorName: O.some("Casey Operator") }))
  expect(banner).toContain("dana@example.test")
  expect(banner).toContain("You can’t change how this person signs in. They can do that in their own session.")
  expect(banner).toContain("Stop")
  expect(banner).not.toContain("Casey Operator")
})
