/** Exercise both approval pages, {@link Device} and {@link Consent}, with a real form and a browser session.
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterEach, onTestFinished, vi } from "vitest"

import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { consentGrant, consentReview } from "@inventory/access-web/Consent/Consent.atoms"
import { Consent } from "@inventory/access-web/Consent/Consent.screen"
import { deviceReview } from "@inventory/access-web/Device/Device.atoms"
import { Device } from "@inventory/access-web/Device/Device.screen"
import { sessionView, switching } from "@inventory/access-web/Session/Session.atoms"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { input } from "../support/input.ts"
import { account, present, session } from "../support/sessionView.ts"

vi.mock("../../src/Session/SessionBrowser.browser.ts", () => ({
  sessionBrowser: { list: Effect.succeed({ current: "user_dana", accounts: [] }) }
}))

vi.mock("../../src/Session/Session.atoms.ts", () => ({
  sessionView: Atom.make(O.none()),
  signedInAsked: Atom.make(false),
  stalePage: Atom.make(O.none()),
  switching: Atom.make(false),
  switchOrganization: Atom.fn(() => Effect.void)
}))

const postBody = (init: RequestInit | undefined) => {
  const body = init?.body
  expect.assert(ArrayBuffer.isView(body))
  return new TextDecoder().decode(body)
}
const member = Member.make({
  id: MemberId.make("mem_dana"),
  name: DisplayName.make("Dana"),
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: DisplayName.make("Prairie")
})
const ready = SessionView.cases.Ready.make({
  actor: present(member),
  email: present(account),
  features: session.features,
  organizations: [],
  error: O.none()
})

const show = (page: { readonly screen: typeof Device; readonly path: string; readonly changing?: boolean }) => {
  window.history.replaceState(null, "", page.path)
  const registry = AtomRegistry.make({
    initialValues: [
      [
        sessionView,
        page.changing === true
          ? SessionView.cases.Ready.make({
              ...ready,
              organizations: [
                OrganizationChoice.make({
                  id: OrganizationId.make("org_harbor"),
                  name: DisplayName.make("Harbor"),
                  memberId: O.none()
                })
              ]
            })
          : ready
      ],
      [switching, page.changing === true]
    ]
  })
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  onTestFinished(() => {
    ReactDOM.flushSync(() => root.unmount())
    registry.dispose()
  })
  ReactDOM.flushSync(() =>
    root.render(React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(page.screen)))
  )
  expect(document.body.textContent).toContain("member@example.test")
  expect(document.body.textContent).toContain("Prairie")
  return registry
}
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  window.history.replaceState(null, "", "/")
})

it("offers no decision when the consent address has no client", () => {
  show({ screen: Consent, path: "/consent" })
  expect(document.body.textContent).toContain("Open the link")
  expect(document.querySelector("button")).toBeNull()
})

it.effect(
  "lets a member correct a rejected linked code and review the new application",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ error: "invalid_request" }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ status: "pending", client_id: "inventory-test" }))
      .mockResolvedValueOnce(Response.json({ client_name: "Stock counter" }))
      .mockResolvedValueOnce(Response.json({ success: true }))
    vi.stubGlobal("fetch", fetcher)
    const registry = show({ screen: Device, path: "/device?user_code=BAD" })
    expect(input("code").value).toBe("BAD")
    expect(fetcher).not.toHaveBeenCalled()
    ReactDOM.flushSync(() => input("code").form?.requestSubmit())
    yield* AtomRegistry.getResult(registry, deviceReview, { suspendOnWaiting: true }).pipe(Effect.flip)
    yield* Effect.yieldNow
    expect(document.body.textContent).toContain("This code could not be read")
    const field = input("code")
    field.value = "abcd-2345"
    ReactDOM.flushSync(() => field.form?.requestSubmit())
    yield* AtomRegistry.getResult(registry, deviceReview, { suspendOnWaiting: true })
    yield* Effect.yieldNow
    expect(document.body.textContent).toContain("Stock counter")
    expect(document.body.textContent).toContain("Approve")
    expect(document.body.textContent).not.toContain("This code could not be read")
    const approve = document.querySelector('button[data-variant="default"]')
    expect.assert(approve instanceof HTMLButtonElement)
    ReactDOM.flushSync(() => approve.click())
    yield* Effect.yieldNow
    expect(fetcher).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: "/api/auth/device/approve" }),
      expect.objectContaining({ method: "POST", credentials: "include" })
    )
    expect(postBody(fetcher.mock.lastCall?.[1])).toBe('{"userCode":"ABCD2345"}')
    expect(document.body.textContent).toContain("The device can continue.")
  })
)

it.effect(
  "returns a denial with the reviewed signed query",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ client_name: "Inventory reader" }))
      .mockResolvedValueOnce(Response.json({ redirect: true, url: "#denied" }))
    vi.stubGlobal("fetch", fetcher)
    const registry = show({ screen: Consent, path: "/consent?client_id=reader&sig=a%2Bb" })
    yield* AtomRegistry.getResult(registry, consentReview, { suspendOnWaiting: true })
    yield* Effect.yieldNow
    expect(document.body.textContent).toContain("Inventory reader")
    const deny = document.querySelector("button")
    expect.assert(deny instanceof HTMLButtonElement)
    expect(deny.textContent).toBe("Deny")
    ReactDOM.flushSync(() => deny.click())
    yield* Effect.yieldNow
    expect(fetcher).toHaveBeenLastCalledWith(
      expect.objectContaining({ pathname: "/api/auth/oauth2/consent" }),
      expect.objectContaining({ method: "POST", credentials: "include" })
    )
    expect(postBody(fetcher.mock.lastCall?.[1])).toBe('{"accept":false,"oauth_query":"client_id=reader&sig=a%2Bb"}')
    expect(window.location.hash).toBe("#denied")
  })
)

it.effect(
  "holds the decision until an organization switch settles",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ client_name: "Inventory reader" }))
    vi.stubGlobal("fetch", fetcher)
    const registry = show({ screen: Consent, path: "/consent?client_id=reader", changing: true })
    yield* AtomRegistry.getResult(registry, consentReview, { suspendOnWaiting: true })
    yield* Effect.yieldNow
    expect(document.body.textContent).toContain("Inventory reader")
    const allow = document.querySelector('button[data-variant="default"]')
    expect.assert(allow instanceof HTMLButtonElement)
    expect(document.body.textContent).toContain("Switch account or organization")
    expect(allow.disabled).toBe(true)
    registry.set(consentGrant.choose, true)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
)

it.effect(
  "offers a fresh decision when history opens another signed request",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ client_name: "Inventory reader" }))
      .mockResolvedValueOnce(Response.json({ redirect: true, url: "#denied" }))
      .mockResolvedValueOnce(Response.json({ client_name: "Warehouse" }))
    vi.stubGlobal("fetch", fetcher)
    const registry = show({ screen: Consent, path: "/consent?client_id=reader&sig=first" })
    yield* AtomRegistry.getResult(registry, consentReview, { suspendOnWaiting: true })
    registry.set(consentGrant.choose, false)
    yield* Effect.yieldNow
    expect(window.location.hash).toBe("#denied")
    window.history.pushState(null, "", "/consent?client_id=warehouse&sig=second")
    window.dispatchEvent(new PopStateEvent("popstate"))
    yield* AtomRegistry.getResult(registry, consentReview, { suspendOnWaiting: true })
    yield* Effect.yieldNow
    expect(document.body.textContent).toContain("Warehouse")
    expect(document.body.textContent).toContain("Allow")
    expect(document.body.textContent).toContain("Deny")
    expect(fetcher).toHaveBeenCalledTimes(3)
  })
)
