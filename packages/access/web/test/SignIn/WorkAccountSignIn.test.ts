/**
 * {@link WorkAccountSignIn} retains the address from {@link workAddress} when discovery finds no provider.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { signInWithWorkAccount, workAddress } from "@inventory/access-web/SignIn/WorkAccountSignIn.atoms"
import { WorkAccountSignIn } from "@inventory/access-web/SignIn/WorkAccountSignIn.component"

it("keeps the typed work email in its field beside the provider discovery refusal", () => {
  const address = "opener@work.example"
  const refused = BetterAuthRefused.make({ status: O.some(404), code: O.none(), sentence: O.some("Provider details") })
  const registry = AtomRegistry.make({ initialValues: [[signInWithWorkAccount, AsyncResult.fail(refused)]] })
  registry.set(workAddress, Redacted.make(address))
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(WorkAccountSignIn))
  )
  registry.dispose()
  expect(markup).toContain(`value="${address}"`)
  expect(markup).toContain('role="alert" class="text-sm text-destructive">No single sign-on provider')
  expect(markup).not.toContain("Provider details")
})
