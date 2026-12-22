/**
 * The provider controls in {@link SocialSignIn} show only the app's callback wording from
 * {@link socialReturnProblem}, and the last-used badge belongs to its control.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { previousLogin } from "@inventory/access-web/SignIn/SignIn.atoms"
import { SocialSignIn } from "@inventory/access-web/SignIn/SocialSignIn.component"

import { socialReturnProblem } from "../../src/SignIn/SocialSignIn.rules.ts"

describe("social provider returns", () => {
  it.each([
    ["access_denied", "Cancelled"],
    ["state_not_found", "Expired"],
    ["state_mismatch", "Expired"],
    ["email_not_verified", "Unverified"],
    ["account_not_linked", "Unverified"],
    ["email_not_found", "MissingEmail"],
    ["discord_email_unverified", "DiscordUnverified"],
    ["discord_link_required", "LinkRequired"],
    ["signup_disabled", "RegistrationClosed"],
    ["BANNED_USER", "Banned"],
    ["unrecognized", "Unavailable"],
    ["__proto__", "Unavailable"]
  ])("maps %s to %s", (code, reason) => {
    const params = new URLSearchParams({ error: code })
    expect(socialReturnProblem(params)).toEqual(O.some(reason))
  })

  it("ignores a description without an error code", () => {
    expect(socialReturnProblem(new URLSearchParams({ error_description: "Provider details" }))).toEqual(O.none())
  })

  it("draws a red line and puts the badge in the matching button", () => {
    globalThis.history.replaceState(null, "", "/sign-in?error=access_denied&error_description=Provider%20details")
    const registry = AtomRegistry.make({ initialValues: [[previousLogin, O.some("microsoft")]] })
    const features = O.some(
      SignInFeatures.make({
        signUp: SignUpOffer.Enum.Closed,
        pwnedPasswordCheck: false,
        testAccounts: O.none(),
        microsoft: O.some(true)
      })
    )
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        RegistryContext.Provider,
        { value: registry },
        React.createElement(SocialSignIn, { features })
      )
    )
    registry.dispose()
    globalThis.history.replaceState(null, "", "/")
    expect(markup).toMatch(
      /<button[^>]*data-size="touch"[^>]*>.*fill="currentColor".*Sign in with Microsoft.*Last used.*<\/button>/
    )
    expect(markup).toContain('role="alert" class="text-sm text-destructive">Sign-in was cancelled.')
    expect(markup).not.toContain("Provider details")
  })
})
