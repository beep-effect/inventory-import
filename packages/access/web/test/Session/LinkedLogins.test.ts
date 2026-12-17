/**
 * The linked sign-ins list renders only the active account's provider names.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it, onTestFinished } from "vitest"

import { linkedLoginsOf } from "@inventory/access-web/Session/LinkedLogins.atoms"
import { LinkedLogins } from "@inventory/access-web/Session/LinkedLogins.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"

import { account, session } from "../support/sessionView.ts"

const markupWith = (providers: ReadonlyArray<"google" | "microsoft">) => {
  const registry = AtomRegistry.make({
    initialValues: [
      [sessionView, session],
      [linkedLoginsOf(account), AsyncResult.success(providers)]
    ]
  })
  onTestFinished(() => registry.dispose())
  return ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(LinkedLogins))
  )
}

it("lists Google and Microsoft without a link or unlink control", () => {
  const markup = markupWith(["google", "microsoft"])
  expect(markup).toContain(">Google</li>")
  expect(markup).toContain(">Microsoft</li>")
  expect(markup).not.toContain("<button")
  expect(markup).not.toContain("<a ")
})

it("shows the empty account message", () => {
  expect(markupWith([])).toContain("This account has no linked Google or Microsoft sign-ins.")
})
