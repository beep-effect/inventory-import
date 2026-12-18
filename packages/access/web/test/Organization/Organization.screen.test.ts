/**
 * Mount the organization page ({@link Organization}) with a controlled session and inspect its native submissions.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import * as English from "@beep/locale/English"

import * as DomainProofState from "@inventory/access-web/Organization/DomainProof.state"
import { proofOf, settingsOf } from "@inventory/access-web/Organization/Organization.atoms"
import { Organization } from "@inventory/access-web/Organization/Organization.screen"
import { sessionView, signedInAsked } from "@inventory/access-web/Session/Session.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"

import { input } from "../support/input.ts"

const values = MutableHashMap.empty<unknown, unknown>()
const submitted = vi.fn()
const valueOf = (atom: unknown) => MutableHashMap.get(values, atom).pipe(O.getOrThrow)
vi.mock("@effect/atom-react", () => ({
  useAtomValue: (atom: unknown) => valueOf(atom),
  useAtom: (atom: unknown) => [valueOf(atom), (value: unknown) => submitted(atom, value)],
  useAtomRefresh: () => vi.fn()
}))
vi.mock("../../src/Session/AuthenticatorCopy.component.tsx", () => ({
  AuthenticatorCopy: ({ secret }: { readonly secret: Redacted.Redacted<string> }) =>
    React.createElement("output", {}, Redacted.value(secret))
}))
const settings = settingsOf("warehouse")
const mount = ({
  role,
  sso,
  proof
}: {
  readonly role: string
  readonly sso: boolean
  readonly proof: DomainProofState.State
}) => {
  MutableHashMap.set(values, readerWording, English.words)
  MutableHashMap.set(values, sessionView, {
    actor: O.some({ role, organizationId: "warehouse", organizationName: "Warehouse" }),
    features: O.some({ sso: O.some(sso) })
  })
  MutableHashMap.set(values, signedInAsked, false)
  MutableHashMap.set(values, settings.rename, AsyncResult.initial())
  MutableHashMap.set(values, settings.register, AsyncResult.initial())
  MutableHashMap.set(values, settings.providerId, "warehouse-login")
  MutableHashMap.set(values, settings.completed, 0)
  MutableHashMap.set(
    values,
    settings.connections,
    AsyncResult.success([{ providerId: "saved", domain: "example.org", domainVerified: false }])
  )
  MutableHashMap.set(values, proofOf("saved"), proof)
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  ReactDOM.flushSync(() => root.render(React.createElement(Organization)))
  return () => ReactDOM.flushSync(() => root.unmount())
}
afterEach(() => {
  document.body.replaceChildren()
  MutableHashMap.clear(values)
  submitted.mockClear()
})

it("shows a member the name without any editable settings", () => {
  const unmount = mount({ role: "editor", sso: true, proof: DomainProofState.initial })
  expect(document.body.textContent).toContain("Warehouse")
  expect(document.querySelector("form")).toBeNull()
  unmount()
})

it("trims an admin's new name and hides SSO on a stage without the plugin", () => {
  const unmount = mount({ role: "admin", sso: false, proof: DomainProofState.initial })
  expect(document.querySelectorAll("form")).toHaveLength(1)
  const field = input("name")
  field.value = "   "
  field.form?.requestSubmit()
  expect(submitted).not.toHaveBeenCalled()
  field.value = "  New name  "
  field.form?.requestSubmit()
  expect(submitted).toHaveBeenCalledWith(settings.rename, "New name")
  unmount()
})

it("resumes a saved connection and submits an OIDC secret only as a redacted value", () => {
  const unmount = mount({ role: "admin", sso: true, proof: DomainProofState.initial })
  expect(document.body.textContent).toContain("/api/auth/sso/callback/warehouse-login")
  const button = document.querySelector("section section button")
  expect.assert(button instanceof HTMLButtonElement)
  button.click()
  expect(submitted).toHaveBeenCalledWith(proofOf("saved"), DomainProofState.Message.cases.Request.make({}))
  submitted.mockClear()
  input("domain").value = "example.org"
  for (const name of ["issuer", "authorizationEndpoint", "tokenEndpoint", "jwksEndpoint", "userInfoEndpoint"])
    input(name).value = "https://login.example.org/" + name
  input("clientId").value = "client"
  const secret = input("clientSecret")
  secret.value = "fixture-secret"
  input("providerId").value = "bad/id"
  secret.form?.requestSubmit()
  expect(submitted).not.toHaveBeenCalled()
  input("providerId").value = "warehouse-login"
  secret.form?.requestSubmit()
  expect(submitted).toHaveBeenCalledWith(
    settings.register,
    expect.objectContaining({ providerId: "warehouse-login", clientSecret: expect.toSatisfy(Redacted.isRedacted) })
  )
  unmount()
})

it("hands the clipboard the exact DNS name and raw TXT value and checks the same connection", () => {
  const unmount = mount({
    role: "admin",
    sso: true,
    proof: DomainProofState.State.cases.Ready.make({ token: Redacted.make("example-proof") })
  })
  const [host, value] = document.querySelectorAll("output")
  expect(host?.textContent).toBe("_better-auth-token-saved.example.org")
  expect(value?.textContent).toBe("example-proof")
  const verify = document.querySelector("section section button")
  expect.assert(verify instanceof HTMLButtonElement)
  verify.click()
  expect(submitted).toHaveBeenCalledWith(proofOf("saved"), DomainProofState.Message.cases.Verify.make({}))
  unmount()
})

it("removes both copy controls and verification after the server confirms the domain", () => {
  const unmount = mount({ role: "admin", sso: true, proof: DomainProofState.State.cases.Verified.make({}) })
  expect(document.body.textContent).toContain("Domain verified")
  expect(document.querySelector("section section button, output")).toBeNull()
  unmount()
})
