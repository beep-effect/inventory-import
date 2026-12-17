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

import * as English from "@beep/locale/English"

import { redeemHandoff } from "@inventory/access-web/Session/BrowserHandoff.atoms"
import { BrowserHandoffSignIn } from "@inventory/access-web/Session/BrowserHandoff.component"
import { changeEmailOpen } from "@inventory/access-web/Session/ChangeEmail.atoms"
import { ChangeEmailDialog } from "@inventory/access-web/Session/ChangeEmail.component"
import { passkeySettingsOf, passkeysOpen } from "@inventory/access-web/Session/Passkey.atoms"
import { PasskeySettings } from "@inventory/access-web/Session/Passkey.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { accountUsername, saveUsername, usernameSettingsOpen } from "@inventory/access-web/Session/Username.atoms"
import { UsernameDialog } from "@inventory/access-web/Session/UsernameDialog.component"
import { codeStepOf, codeStepWaitingOf } from "@inventory/access-web/SignIn/CodeStep.atoms"
import * as CodeStepState from "@inventory/access-web/SignIn/CodeStep.state"
import { ResetPassword } from "@inventory/access-web/SignIn/ResetPassword.screen"
import { SecondFactorStep } from "@inventory/access-web/SignIn/SecondFactorStep.component"
import * as SignInState from "@inventory/access-web/SignIn/SignIn.state"
import { signInCard } from "@inventory/access-web/SignIn/SignInCard.atoms"
import { signInLabels } from "@inventory/access-web/SignIn/SignInWords.atoms"
import { VerifyAddress } from "@inventory/access-web/SignIn/VerifyAddress.screen"
import { readerWording } from "@inventory/client/Reader.atoms"

import { signInBook } from "../../src/SignIn/SignInWords.catalog.ts"

expect.addEqualityTesters([
  (left: unknown, right: unknown) =>
    Redacted.isRedacted(left) && Redacted.isRedacted(right) ? Eq.equals(left, right) : undefined
])

const values = MutableHashMap.empty<unknown, unknown>()
const submitted = vi.fn()
beforeEach(() => {
  MutableHashMap.set(values, readerWording, English.words)
  MutableHashMap.set(values, signInLabels, English.words.say(signInBook))
  MutableHashMap.set(values, codeStepWaitingOf("ResetPassword"), false)
  const passkeys = passkeySettingsOf("member")
  for (const action of [redeemHandoff, saveUsername, passkeys.list, passkeys.add, passkeys.remove]) {
    MutableHashMap.set(values, action, AsyncResult.initial())
  }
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

it("clears a recovery code before sending it to the sign-in card", () => {
  MutableHashMap.set(
    values,
    signInCard,
    SignInState.State.cases.Proving.make({
      methods: ["totp"],
      proof: "RecoveryCode",
      trust: false,
      problem: O.none()
    })
  )
  const root = render(React.createElement(SecondFactorStep))
  const field = input("code")
  refuseDisabledControl(field)
  field.value = "backup-code"
  submit(field)
  expect(submitted).toHaveBeenCalledWith(
    signInCard,
    SignInState.Message.cases.Submit.make({ code: Redacted.make("backup-code") })
  )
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

/** A code step waiting for the code sent to this address. */
const entering = (address: string) =>
  CodeStepState.State.cases.Entering.make({
    address: Redacted.make(address),
    problem: O.none(),
    codeWrong: false,
    wait: 0
  })

it("reads only the email on the send step, then clears the code on confirmation", () => {
  MutableHashMap.set(values, codeStepOf("ResetPassword"), CodeStepState.initial)
  const request = render(React.createElement(ResetPassword))
  const email = input("email")
  email.value = "owner@example.com"
  submit(email)
  expect(submitted).toHaveBeenCalledWith(
    codeStepOf("ResetPassword"),
    CodeStepState.Message.cases.Send.make({ address: Redacted.make(email.value) })
  )
  ReactDOM.flushSync(() => request.unmount())
  MutableHashMap.set(values, codeStepOf("VerifyAddress"), entering(email.value))
  const confirmation = render(React.createElement(VerifyAddress, { primary: true }))
  const code = input("code")
  code.value = "123456"
  submit(code)
  expect(submitted).toHaveBeenCalledWith(
    codeStepOf("VerifyAddress"),
    CodeStepState.Message.cases.Submit.make({ code: Redacted.make("123456"), second: O.none() })
  )
  expect(code.value).toBe("")
  ReactDOM.flushSync(() => confirmation.unmount())
})

it("submits code and password together and sends no code without its password", () => {
  MutableHashMap.set(values, codeStepOf("ResetPassword"), entering("owner@example.com"))
  const root = render(React.createElement(ResetPassword))
  const code = input("code")
  const password = input("second")
  code.value = "123456"
  password.value = "an-example-password"
  submit(code)
  expect(submitted).toHaveBeenCalledWith(
    codeStepOf("ResetPassword"),
    CodeStepState.Message.cases.Submit.make({
      code: Redacted.make("123456"),
      second: O.some(Redacted.make("an-example-password"))
    })
  )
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
  expect(code.value).toBe("654321")
  expect(submitted).toHaveBeenCalledTimes(1)
  ReactDOM.flushSync(() => root.unmount())
})

it("requires both current-address code and new address in the same native submit", () => {
  MutableHashMap.set(values, sessionView, { email: O.some(Redacted.make("previous@example.com")) })
  MutableHashMap.set(values, changeEmailOpen, true)
  MutableHashMap.set(values, codeStepOf("NewAddress"), CodeStepState.initial)
  MutableHashMap.set(values, codeStepOf("CurrentAddress"), entering("previous@example.com"))
  const root = render(React.createElement(ChangeEmailDialog))
  const code = input("code")
  const email = input("second")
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
  expect(submitted).toHaveBeenCalledWith(
    codeStepOf("CurrentAddress"),
    CodeStepState.Message.cases.Submit.make({
      code: Redacted.make("123456"),
      second: O.some(Redacted.make("next@example.com"))
    })
  )
  expect(document.body.textContent).toContain("previous@example.com")
  ReactDOM.flushSync(() => root.unmount())
})
