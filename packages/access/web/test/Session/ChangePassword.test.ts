/**
 * Drive the native form in {@link ChangePassword} and observe its effects at the auth driver.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
// @vitest-environment jsdom
import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterEach, expect, onTestFinished, vi } from "vitest"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { changePasswordOf } from "@inventory/access-web/Session/ChangePassword.atoms"
import { ChangePassword } from "@inventory/access-web/Session/ChangePassword.component"
import * as ChangePasswordState from "@inventory/access-web/Session/ChangePassword.state"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"

import { passwordStrength } from "../../src/Session/PasswordStrength.rules.ts"
import { input } from "../support/input.ts"
import { account, session } from "../support/sessionView.ts"

const activeEmail = vi.fn(() => "member@example.test")
vi.mock("../../src/Session/SessionBrowser.browser.ts", () => ({
  sessionBrowser: {
    current: Effect.succeed("owner"),
    remember: () => Effect.void,
    list: Effect.sync(() => ({
      current: "owner",
      accounts: [{ id: "owner", name: "Member", email: O.getOrThrow(AccountEmail.decodeOption(activeEmail())) }]
    }))
  }
}))

const submitted = vi.fn()
const response = vi.fn<() => Effect.Effect<void, BetterAuthRefused>>(() => Effect.void)
const { Message, State, initial, update } = ChangePasswordState

vi.mock("@beep/better-auth/Client", () => ({
  betterAuthClient: {},
  memberPasskeys: {},
  withFreshAccount:
    () =>
    <A>(effect: A) =>
      effect,
  accountSettings: {
    changePassword: (input: {
      readonly currentPassword: Redacted.Redacted<string>
      readonly newPassword: Redacted.Redacted<string>
    }) =>
      Effect.sync(() => {
        submitted(Redacted.value(input.currentPassword), Redacted.value(input.newPassword))
      }).pipe(Effect.andThen(Effect.suspend(response)))
  }
}))

afterEach(() => {
  document.body.replaceChildren()
  submitted.mockClear()
})

const setUp = () => {
  const registry = AtomRegistry.make({ initialValues: [[sessionView, session]] })
  const container = document.body.appendChild(document.createElement("div"))
  const root = ReactDOMClient.createRoot(container)
  ReactDOM.flushSync(() =>
    root.render(React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(ChangePassword)))
  )
  return {
    registry,
    close: () => {
      ReactDOM.flushSync(() => root.unmount())
      registry.dispose()
    }
  }
}

const submit = ({
  currentPassword,
  newPassword
}: {
  readonly currentPassword: string
  readonly newPassword: string
}) => {
  const current = input("currentPassword")
  const next = input("newPassword")
  const form = current.form
  expect.assert(form instanceof HTMLFormElement)
  current.value = currentPassword
  next.value = newPassword
  ReactDOM.flushSync(() => form.requestSubmit())
  expect([current.value, next.value]).toEqual(["", ""])
}

it.effect(
  "sends a weak but length-valid password and clears both inputs on submit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const view = setUp()
    onTestFinished(view.close)
    const weak = "aaaaaaaaaaaa"
    expect(passwordStrength(Redacted.make(weak))).toBe(1)
    submit({ currentPassword: "fake-old-password", newPassword: weak })
    yield* Effect.promise(() =>
      vi.waitFor(() => {
        expect(submitted).toHaveBeenCalledExactlyOnceWith("fake-old-password", weak)
        expect(ChangePasswordState.State.guards.Changed(view.registry.get(changePasswordOf(account).state))).toBe(true)
      })
    )
  })
)

it.effect(
  "explains a breached password using catalogue wording",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const view = setUp()
    response.mockReturnValueOnce(
      Effect.fail(
        BetterAuthRefused.make({
          status: O.some(400),
          code: O.some("PASSWORD_COMPROMISED"),
          sentence: O.some("Upstream error wording")
        })
      )
    )
    onTestFinished(view.close)
    submit({ currentPassword: "fake-old-password", newPassword: "fixture-compromised" })
    yield* Effect.promise(() =>
      vi.waitFor(() => {
        expect(document.querySelector('[role="alert"]')?.textContent).toBe(
          "That password appeared in a data breach. Choose a different one."
        )
        expect(document.body.textContent).not.toContain("Upstream error wording")
      })
    )
  })
)

it.effect(
  "refuses to submit a password change after another tab switches accounts",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const view = setUp()
    onTestFinished(view.close)
    activeEmail.mockReturnValueOnce("other@example.test")
    submit({ currentPassword: "fake-current", newPassword: "fake-replacement" })
    yield* Effect.promise(() =>
      vi.waitFor(() => {
        expect(State.guards.Refused(view.registry.get(changePasswordOf(account).state))).toBe(true)
      })
    )
    expect(submitted).not.toHaveBeenCalled()
  })
)

it("keeps passwords out of visible state and suppresses a second submission while waiting", () => {
  const passwords = { currentPassword: Redacted.make("fixture-old"), newPassword: Redacted.make("fixture-new") }
  const submitted = Message.cases.Submitted.make(passwords)
  const started = update(initial, submitted)
  expect(started.state).toEqual(State.cases.Changing.make({}))
  expect(started.intents).toHaveLength(1)
  expect(update(started.state, submitted).intents).toEqual([])
  expect(update(started.state, Message.cases.Changed.make({})).state).toEqual(State.cases.Changed.make({}))
})
