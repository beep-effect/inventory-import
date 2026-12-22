/**
 * {@link LinkedLogins} renders only the active account's provider names.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it, onTestFinished } from "vitest"

import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { linkedLoginsOf } from "@inventory/access-web/Session/LinkedLogins.atoms"
import { LinkedLogins } from "@inventory/access-web/Session/LinkedLogins.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"

import { account, present, session } from "../support/sessionView.ts"

const markupWith = ({
  providers,
  discord
}: {
  readonly providers: ReadonlyArray<"google" | "microsoft" | "discord">
  readonly discord: boolean
}) => {
  const view = SessionView.cases.NoOrganization.make({
    ...session,
    features: present(SignInFeatures.make({ discord, testAccounts: O.none(), pwnedPasswordCheck: false }))
  })
  const registry = AtomRegistry.make({
    initialValues: [
      [sessionView, view],
      [linkedLoginsOf(account), AsyncResult.success(providers)]
    ]
  })
  onTestFinished(() => registry.dispose())
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(LinkedLogins))
  )
}

it("lists Google and Microsoft without a link or unlink control", () => {
  const markup = markupWith({ providers: ["google", "microsoft"], discord: false })
  expect(markup).toContain(">Google</li>")
  expect(markup).toContain(">Microsoft</li>")
  expect(markup).not.toContain("<button")
  expect(markup).not.toContain("<a ")
})

it("shows the empty account message", () => {
  expect(markupWith({ providers: [], discord: false })).toContain("This account has no linked sign-ins.")
})

it("offers Discord linking only for an enabled account without a Discord login", () => {
  expect(markupWith({ providers: [], discord: true })).toContain("Connect Discord")
  const linked = markupWith({ providers: ["discord"], discord: true })
  expect(linked).toContain(">Discord</li>")
  expect(linked).not.toContain("Connect Discord")
  expect(markupWith({ providers: [], discord: false })).not.toContain("Connect Discord")
})
