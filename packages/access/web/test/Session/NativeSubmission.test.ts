/**
 * Drive the access screens' native forms through submit and observe the values delivered to the action atoms.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import * as Eq from "effect/Equal"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { browserTrusted, recoveryCodeChosen, secondFactor } from "@inventory/access-web/Session/Authenticator.atoms"
import { AuthenticatorSignIn } from "@inventory/access-web/Session/Authenticator.component"
import { redeemHandoff } from "@inventory/access-web/Session/BrowserHandoff.atoms"
import { BrowserHandoffSignIn } from "@inventory/access-web/Session/BrowserHandoff.component"
import {
  askCurrentCode,
  askEmailChange,
  changeEmailDone,
  changeEmailOpen,
  currentCodeAsked,
  nextAddress
} from "@inventory/access-web/Session/ChangeEmail.atoms"
import { ChangeEmailDialog } from "@inventory/access-web/Session/ChangeEmail.component"
import { passkeySettingsOf, passkeysOpen } from "@inventory/access-web/Session/Passkey.atoms"
import { PasskeySettings } from "@inventory/access-web/Session/Passkey.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { accountUsername, saveUsername, usernameSettingsOpen } from "@inventory/access-web/Session/Username.atoms"
import { UsernameDialog } from "@inventory/access-web/Session/UsernameDialog.component"
import { askReset, confirmReset, resetDestination, resetDone } from "@inventory/access-web/SignIn/ResetPassword.atoms"
import { ResetPassword } from "@inventory/access-web/SignIn/ResetPassword.screen"
import {
  askVerification,
  confirmVerification,
  verifyDestination,
  verifyDone
} from "@inventory/access-web/SignIn/VerifyAddress.atoms"
import { VerifyAddress } from "@inventory/access-web/SignIn/VerifyAddress.screen"

expect.addEqualityTesters([
  (left: unknown, right: unknown) =>
    Redacted.isRedacted(left) && Redacted.isRedacted(right) ? Eq.equals(left, right) : undefined
])

const values = MutableHashMap.empty<unknown, unknown>()
const submitted = vi.fn()
beforeEach(() => {
  const passkeys = passkeySettingsOf("member")
  for (const action of [
    redeemHandoff,
    secondFactor,
    saveUsername,
    askReset,
    confirmReset,
    askVerification,
    confirmVerification,
    askCurrentCode,
    askEmailChange,
    passkeys.list,
    passkeys.add,
    passkeys.remove
  ]) {
    MutableHashMap.set(values, action, AsyncResult.initial())
  }
  MutableHashMap.set(values, resetDone, false)
  MutableHashMap.set(values, verifyDone, false)
})
const valueOf = (atom: unknown) => MutableHashMap.get(values, atom).pipe(O.getOrThrow)
const setter = (atom: unknown) => (value: unknown) => submitted(atom, value)

vi.mock("@effect/atom-react", () => ({
  useAtomSet: (atom: unknown) => setter(atom),
  useAtomValue: (atom: unknown) => valueOf(atom),
  useAtom: (atom: unknown) => [valueOf(atom), setter(atom)],
  useAtomRefresh: () => vi.fn()
}))

const render = (element: React.ReactElement) => {
  const container = document.body.appendChild(document.createElement("div"))
  const root = ReactDOMClient.createRoot(container)
  ReactDOM.flushSync(() => root.render(element))
  return root
}

afterEach(() => {
  document.body.replaceChildren()
  MutableHashMap.clear(values)
  submitted.mockClear()
})

const input = (name: string) => {
  const field = document.querySelector(`input[name="${name}"]`)
  expect.assert(field instanceof HTMLInputElement)
  return field
}

const submit = (field: HTMLInputElement) => {
  const form = field.form
  expect.assert(form instanceof HTMLFormElement)
  form.requestSubmit()
}

const refuseDisabledControl = (field: HTMLInputElement) => {
  field.disabled = true
  submit(field)
  expect(submitted).not.toHaveBeenCalled()
  field.disabled = false
}

it("redeems only the first handoff control and clears both controls", () => {
  const root = render(React.createElement(BrowserHandoffSignIn))
  const trigger = document.querySelector("button")
  expect.assert(trigger instanceof HTMLButtonElement)
  ReactDOM.flushSync(() => trigger.click())
  const field = input("token")
  refuseDisabledControl(field)
  field.value = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  const duplicate = document.createElement("input")
  duplicate.name = field.name
  duplicate.value = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
  field.after(duplicate)
  submit(field)
  expect(submitted).toHaveBeenCalledWith(redeemHandoff, Redacted.make("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"))
  expect([field.value, duplicate.value]).toEqual(["", ""])
  ReactDOM.flushSync(() => root.unmount())
})

it("clears the authenticator secret before sending the selected recovery and trust values", () => {
  MutableHashMap.set(values, recoveryCodeChosen, true)
  MutableHashMap.set(values, browserTrusted, false)
  const root = render(React.createElement(AuthenticatorSignIn))
  const field = input("confirmation")
  refuseDisabledControl(field)
  field.value = "backup-code"
  submit(field)
  expect(submitted).toHaveBeenCalledWith(secondFactor, {
    recovery: true,
    trustBrowser: false,
    code: Redacted.make("backup-code")
  })
  expect(field.value).toBe("")
  ReactDOM.flushSync(() => root.unmount())
})

it("adds a plain passkey display name and preserves the input", () => {
  MutableHashMap.set(values, passkeysOpen, true)
  const root = render(React.createElement(PasskeySettings, { member: "member" }))
  const field = input("name")
  refuseDisabledControl(field)
  field.value = "Laptop"
  submit(field)
  expect(submitted).toHaveBeenCalledWith(passkeySettingsOf("member").add, "Laptop")
  expect(field.value).toBe("Laptop")
  ReactDOM.flushSync(() => root.unmount())
})

it("submits the username with the previous value from session state", () => {
  const previous = O.some(Redacted.make("oldname"))
  MutableHashMap.set(values, usernameSettingsOpen, true)
  MutableHashMap.set(values, accountUsername, AsyncResult.success(previous))
  const root = render(React.createElement(UsernameDialog))
  const field = input("username")
  refuseDisabledControl(field)
  field.value = "newname"
  submit(field)
  expect(submitted).toHaveBeenCalledWith(saveUsername, { username: Redacted.make("newname"), previous })
  ReactDOM.flushSync(() => root.unmount())
})

it("reads only the email on the send step, then resets the verification code on confirmation", () => {
  MutableHashMap.set(values, resetDestination, O.none())
  const request = render(React.createElement(ResetPassword))
  const email = input("email")
  email.value = "owner@example.com"
  submit(email)
  expect(submitted).toHaveBeenCalledWith(askReset, Redacted.make(email.value))
  ReactDOM.flushSync(() => request.unmount())
  MutableHashMap.set(values, verifyDestination, O.some(Redacted.make(email.value)))
  const confirmation = render(React.createElement(VerifyAddress))
  const code = input("code")
  code.value = "123456"
  submit(code)
  expect(submitted).toHaveBeenCalledWith(confirmVerification, Redacted.make("123456"))
  expect(code.value).toBe("")
  ReactDOM.flushSync(() => confirmation.unmount())
})

it("submits code and password together and clears a valid code even when its password is missing or a file", () => {
  MutableHashMap.set(values, resetDestination, O.some(Redacted.make("owner@example.com")))
  const root = render(React.createElement(ResetPassword))
  const code = input("code")
  const password = input("password")
  code.value = "123456"
  password.value = "an-example-password"
  submit(code)
  expect(submitted).toHaveBeenCalledWith(confirmReset, {
    code: Redacted.make("123456"),
    password: Redacted.make("an-example-password")
  })
  expect([code.value, password.value]).toEqual(["", ""])
  code.disabled = true
  password.value = "still-present-password"
  submit(password)
  expect(password.value).toBe("still-present-password")
  expect(submitted).toHaveBeenCalledTimes(1)
  code.disabled = false
  password.remove()
  code.value = "654321"
  submit(code)
  expect(code.value).toBe("")
  code.after(password)
  password.type = "file"
  password.required = false
  code.value = "654321"
  submit(code)
  expect(code.value).toBe("")
  expect(submitted).toHaveBeenCalledTimes(1)
  ReactDOM.flushSync(() => root.unmount())
})

it("requires both current-address code and new address in the same native submit", () => {
  MutableHashMap.set(values, sessionView, { email: O.some(Redacted.make("previous@example.com")) })
  MutableHashMap.set(values, changeEmailOpen, true)
  MutableHashMap.set(values, changeEmailDone, false)
  MutableHashMap.set(values, currentCodeAsked, true)
  MutableHashMap.set(values, nextAddress, O.none())
  const root = render(React.createElement(ChangeEmailDialog))
  const code = input("current-code")
  const email = input("email")
  code.value = "123456"
  email.value = "invalid"
  submit(code)
  expect(submitted).not.toHaveBeenCalled()
  email.value = "next@example.com"
  email.disabled = true
  submit(code)
  expect(submitted).not.toHaveBeenCalled()
  email.disabled = false
  submit(code)
  expect(submitted).toHaveBeenCalledWith(askEmailChange, {
    code: Redacted.make(code.value),
    email: Redacted.make(email.value)
  })
  ReactDOM.flushSync(() => root.unmount())
})
