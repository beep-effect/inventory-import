/**
 * Native {@link AuthenticatorSettings} enrollment and recovery-code controls exercise the scoped atoms and driver
 * boundary.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { afterEach, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { vi } from "vitest"

import { ChallengeResponse } from "@beep/better-auth/ClientSchema"

import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AuthenticatorSettings } from "@inventory/access-web/Session/Authenticator.component"

const driver = vi.hoisted(() => ({
  status: vi.fn<
    () => Effect.Effect<{
      readonly enabled: boolean
      readonly hasPassword: boolean
      readonly userId: string
      readonly email: Redacted.Redacted<string>
    }>
  >(),
  send: vi.fn(),
  redeem: vi.fn(),
  enroll: vi.fn(),
  verify: vi.fn(),
  replace: vi.fn(),
  bind: vi.fn()
}))
vi.mock("@beep/better-auth/Client", () => ({
  makeSessionBrowser: () => ({}),
  makeDemoBrowser: () => ({}),
  betterAuthClient: {},
  memberPasskeys: {},
  withFreshAccount:
    (userId: string) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.suspend(() => {
        driver.bind(userId)
        return effect
      }),
  accountSettings: {
    authenticatorStatus: Effect.suspend(driver.status),
    requestAuthenticatorEnrollmentCode: (email: Redacted.Redacted<string>) =>
      ChallengeResponse.pipe(Effect.tap((token) => Effect.sync(() => driver.send(email, token)))),
    redeemAuthenticatorEnrollmentCode: (input: {
      readonly email: Redacted.Redacted<string>
      readonly code: Redacted.Redacted<string>
    }) => ChallengeResponse.pipe(Effect.tap((token) => Effect.sync(() => driver.redeem(input, token)))),
    enrollAuthenticator: driver.enroll,
    verifyAuthenticator: driver.verify,
    regenerateBackupCodes: driver.replace
  }
}))
vi.mock("../../src/Session/Session.atoms.ts", () => ({
  sessionView: Atom.make({ email: O.some(Redacted.make("member@example.test")) })
}))
vi.mock("../../src/Session/RecoveryHistory.component.tsx", () => ({ RecoveryHistory: () => null }))
vi.mock("../../src/SignIn/Turnstile.browser.ts", () => ({
  takeChallenge: Effect.succeedSome(Redacted.make("fixture-turnstile-response"))
}))

const email = Redacted.make("member@example.test")
const setup = {
  totpURI: Redacted.make("otpauth://totp/Inventory:fixture?secret=JBSWY3DPEHPK3PXP"),
  backupCodes: [Redacted.make("initial-fixture-code")]
}
const cleanup: Array<() => void> = []

afterEach(() => {
  for (const close of cleanup.splice(0)) close()
  document.body.replaceChildren()
  vi.resetAllMocks()
})

const open = (features: O.Option<SignInFeatures>) => {
  const registry = AtomRegistry.make()
  const container = document.body.appendChild(document.createElement("div"))
  const root = ReactDOMClient.createRoot(container)
  ReactDOM.flushSync(() =>
    root.render(
      React.createElement(
        RegistryContext.Provider,
        { value: registry },
        React.createElement(AuthenticatorSettings, { features })
      )
    )
  )
  cleanup.push(() => {
    ReactDOM.flushSync(() => root.unmount())
    registry.dispose()
  })
  return container
}

const click = (label: string) =>
  Effect.promise(() =>
    vi.waitFor(() => {
      const button = A.findFirst(document.querySelectorAll("button"), (item) => item.textContent === label)
      expect.assert(O.isSome(button))
      ReactDOM.flushSync(() => button.value.click())
    })
  )

const submit = (proof: string) =>
  Effect.promise(() =>
    vi.waitFor(() => {
      const input = document.querySelector('input[name="proof"]')
      expect.assert(input instanceof HTMLInputElement)
      const form = input.form
      expect.assert(form instanceof HTMLFormElement)
      input.value = proof
      ReactDOM.flushSync(() => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
      expect(input.value).toBe("")
    })
  )

const visible = (container: HTMLElement) => (text: string) =>
  Effect.promise(() => vi.waitFor(() => expect(container.textContent).toContain(text)))

it.effect(
  "displays the QR and manual key before verification, then displays and clears the initial codes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    driver.status.mockReturnValue(Effect.succeed({ enabled: false, hasPassword: true, userId: "account-one", email }))
    driver.enroll.mockReturnValue(Effect.succeed(setup))
    driver.verify.mockReturnValue(Effect.void)
    const container = open(O.none())

    yield* click("Set up authenticator")
    yield* submit("fixture-password")
    yield* visible(container)("JBSWY3DPEHPK3PXP")
    expect(container.querySelector("svg path")).not.toBeNull()
    expect(container.textContent).not.toContain("initial-fixture-code")
    expect(driver.enroll).toHaveBeenCalledExactlyOnceWith(O.some(Redacted.make("fixture-password")))

    yield* submit("123456")
    yield* visible(container)("initial-fixture-code")
    expect(container.textContent).not.toContain("JBSWY3DPEHPK3PXP")
    expect(driver.verify).toHaveBeenCalledExactlyOnceWith(Redacted.make("123456"))
    expect(driver.bind.mock.calls).toEqual([["account-one"], ["account-one"]])

    yield* click("Done")
    yield* visible(container)("Your authenticator is enabled.")
    expect(container.textContent).not.toContain("initial-fixture-code")
  })
)

it.effect(
  "warns before replacing, then shows a one-time result for the original account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    driver.status.mockReturnValue(Effect.succeed({ enabled: true, hasPassword: false, userId: "account-one", email }))
    driver.replace.mockReturnValue(Effect.succeed([Redacted.make("replacement-fixture-code")]))
    const container = open(O.none())

    yield* click("Replace recovery codes")
    yield* visible(container)("immediately invalidates all your old codes")
    expect(driver.replace).not.toHaveBeenCalled()
    yield* click("Replace recovery codes")
    yield* visible(container)("replacement-fixture-code")
    expect(driver.replace).toHaveBeenCalledExactlyOnceWith(O.none())
    expect(driver.bind).toHaveBeenCalledExactlyOnceWith("account-one")
    yield* click("Done")
    expect(container.textContent).not.toContain("replacement-fixture-code")
  })
)

it.effect(
  "withholds actions when the auth driver answers for a different account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    driver.status.mockReturnValue(
      Effect.succeed({
        enabled: true,
        hasPassword: false,
        userId: "account-two",
        email: Redacted.make("other@example.test")
      })
    )
    const container = open(O.none())
    yield* visible(container)("Could not load authenticator settings.")
    expect(container.textContent).not.toContain("Replace recovery codes")
  })
)

it.effect(
  "sends and redeems the email proof with Turnstile before enabling a passwordless account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    driver.status.mockReturnValue(Effect.succeed({ enabled: false, hasPassword: false, userId: "account-one", email }))
    driver.enroll.mockReturnValue(Effect.succeed(setup))
    const features = SignInFeatures.make({
      testAccounts: O.none(),
      emailCode: O.some(true),
      widgetSiteKey: O.some("public-test-site-key"),
      pwnedPasswordCheck: false
    })
    const container = open(O.some(features))

    yield* click("Set up authenticator")
    expect(container.querySelector("iframe[data-sign-in-verification]")).not.toBeNull()
    yield* visible(container)("We’ll send a confirmation code to this address.")
    yield* visible(container)("member@example.test")
    yield* click("Send confirmation code")
    yield* visible(container)("Email confirmation code")
    const challenge = O.some(Redacted.make("fixture-turnstile-response"))
    expect(driver.send).toHaveBeenCalledExactlyOnceWith(email, challenge)
    expect(driver.enroll).not.toHaveBeenCalled()

    yield* submit("234567")
    yield* visible(container)("Scan this QR code")
    expect(driver.redeem).toHaveBeenCalledExactlyOnceWith({ email, code: Redacted.make("234567") }, challenge)
    expect(driver.enroll).toHaveBeenCalledExactlyOnceWith(O.none())
  })
)
