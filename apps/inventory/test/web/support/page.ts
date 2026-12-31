/**
 * A browser page for the app's atoms in Node, with window and storage stand-ins. The HTTP client answers when the
 * test says and the lock adapter records the names it grants. Open the page before importing the app, which asks
 * who is signed in as it starts.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { vi } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { NoOrganization, Ready, SessionState, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { LockAsked } from "@inventory/client/Locks.browser"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import "./toast.ts"

/** What a page did and has, for the test to look at and to set. */
export interface Page {
  /** Where the app left the page for, each time it did. */
  readonly left: ReadonlyArray<string>
  /** How many times the page was loaded again as it was. */
  readonly reloads: { readonly times: number }
  /** What the browser keeps for every tab, and for this tab. */
  readonly kept: Record<string, string>
  readonly tab: Record<string, string>
  /** The names of the locks granted on this page. */
  readonly locks: ReadonlyArray<string>
  /** Session reads and sign-in requests in send order, answered when the test says. */
  readonly asked: ReadonlyArray<{
    readonly path: string
    readonly method: string
    readonly headers: R.ReadonlyRecord<string, string>
    readonly answer: { (status: number): (body: string) => void; (body: string, status: number): void }
    readonly fail: () => void
  }>
}

/** Each request is recorded by the page open when the client sends it. */
const open = MutableRef.make<((request: Page["asked"][number]) => void) | undefined>(undefined)
vi.mock("effect/http/FetchHttpClient", () => ({
  RequestInit: class RequestInit extends Context.Service<RequestInit, globalThis.RequestInit>()(
    "effect/http/FetchHttpClient/RequestInit"
  ) {},
  layer: Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.callback<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>((resume) => {
        const path = new URL(request.url, "http://localhost").pathname
        // This capability request has no session payload. Keep it out of the queue of identity reads.
        if (path === "/api/purchasing/available") {
          const response = new Response(null, { status: 204, headers: { "x-purchasing": "available" } })
          return resume(Effect.succeed(HttpClientResponse.fromWeb(request, response)))
        }
        MutableRef.get(open)?.({
          path,
          method: request.method,
          headers: request.headers,
          answer: dual(2, (body: string, status: number): void =>
            resume(
              Effect.succeed(
                HttpClientResponse.fromWeb(
                  request,
                  // A browser refuses a body, even an empty one, on a 204.
                  new Response(status === 204 ? null : body, {
                    status,
                    headers: R.singleton("content-type", "application/json")
                  })
                )
              )
            )
          ),
          fail: () =>
            resume(
              Effect.fail(
                new HttpClientError.HttpClientError({
                  reason: new HttpClientError.TransportError({ request, cause: new TypeError("the network") })
                })
              )
            )
        })
      })
    )
  )
}))

const locks = MutableRef.make<Array<string>>([])

/** Grant a lock on a later turn, as the browser does. */
const grant = (asked: LockAsked): Effect.Effect<boolean> =>
  Effect.suspend(() => {
    const granted = MutableRef.get(locks)
    return Effect.andThen(
      Effect.yieldNow,
      Effect.sync(() => {
        granted.push(asked.name)
        return true
      })
    )
  })

vi.mock("@inventory/client/Locks.browser", () => ({
  holdLock: grant,
  waitForLock: (asked: LockAsked) => Effect.asVoid(grant(asked)),
  heldLocks: () => Effect.sync(() => MutableRef.get(locks))
}))

/** A fresh browser page starts here; its stores belong to that page. */
export const pageStart = () => ({ at: "/", brands: A.empty<string>(), kept: {}, tab: {} })

/** The request at `index` of those that asked who is signed in, which must have been sent. */
const askedAt: {
  (index: number): (page: Page) => Page["asked"][number]
  (page: Page, index: number): Page["asked"][number]
} = dual(2, (page: Page, index: number): Page["asked"][number] => {
  const request = A.get(page.asked, index)
  assertTrue(O.isSome(request), `no request ${index} asked who is signed in`)
  return request.value
})

/** Answers the request at `index` with `body` and `status`; fails the test at once when it was never sent. */
export const answerAt: {
  (index: number, body: string, status: number): (page: Page) => void
  (page: Page, index: number, body: string, status: number): void
} = dual(4, (page: Page, index: number, body: string, status: number): void =>
  askedAt(page, index).answer(body, status)
)

/** Fails the request at `index` as a network failure; fails the test at once when it was never sent. */
export const failAt: {
  (index: number): (page: Page) => void
  (page: Page, index: number): void
} = dual(2, (page: Page, index: number): void => askedAt(page, index).fail())

/** Puts a page in place of the one before it, at `at`, with what the browser keeps, and gives what it does. */
export const openPage = (input: {
  readonly at: string
  readonly kept: Record<string, string>
  readonly tab: Record<string, string>
  /** What the browser calls itself and its engine. Only one built on Chromium says so. */
  readonly brands: ReadonlyArray<string>
}): Page => {
  const left: Array<string> = []
  const locksHeld: Array<string> = []
  const asked: Array<Page["asked"][number]> = []
  const reloads = MutableRef.make(0)
  const page: Page = {
    left,
    reloads: {
      get times() {
        return MutableRef.get(reloads)
      }
    },
    kept: input.kept,
    tab: input.tab,
    locks: locksHeld,
    asked
  }
  MutableRef.set(open, (request) => {
    asked.push(request)
  })
  MutableRef.set(locks, locksHeld)
  // Effect HTTP resolves relative sign-in routes from the browser origin and path before invoking the client.
  const location = {
    origin: "http://localhost",
    pathname: "/",
    search: "",
    href: "http://localhost/",
    hash: "",
    assign: (to: string) => left.push(to),
    reload: () => {
      MutableRef.update(reloads, Num.increment)
    }
  }
  const goTo: History["pushState"] = (_state, _title, to) => {
    const url = new URL(String(to), "http://localhost")
    location.origin = url.origin
    location.pathname = url.pathname
    location.search = url.search
    location.href = url.href
    location.hash = url.hash
  }
  goTo(null, "", input.at)
  const brands = A.map(input.brands, (brand) => ({ brand }))
  const navigator = { locks: {}, userAgentData: { brands } }
  const window = Object.assign(new EventTarget(), {
    innerWidth: 1440,
    isSecureContext: true,
    navigator,
    location,
    history: { pushState: goTo, replaceState: goTo },
    localStorage: StorageTwin.storageOf(page.kept),
    sessionStorage: StorageTwin.storageOf(page.tab),
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })
  })
  Object.assign(globalThis, {
    window,
    location,
    // ui-sdk asks whether the browser has the top layer before it draws a popup: this one has, so a popup is drawn in
    // place, as in a browser.
    HTMLElement: class {
      showPopover() {}
    },
    document: Object.assign(new EventTarget(), {
      cookie: "",
      visibilityState: "visible",
      querySelector: () => null
    })
  })
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: navigator })
  return page
}

const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false, signUp: "Closed" })
const featuresWithOffline = SignInFeatures.make(Struct.assign(features, { offlineImport: O.some(true) }))
const organizations = [
  OrganizationChoice.make({
    memberId: O.none(),
    id: OrganizationId.make("org_prairie"),
    name: DisplayName.make("Prairie")
  }),
  OrganizationChoice.make({
    memberId: O.none(),
    id: OrganizationId.make("org_northline"),
    name: DisplayName.make("Northline")
  })
]
/** A session answer as the server writes it, through the contract's own schema. */
const sessionJson = (state: SessionState): string =>
  Result.getOrThrowWith(SessionState.FromJson.encodeResult(state), identity)

/**
 * A web fixture's test account
 *
 * @see {@link TestAccount.Encoded} for the fixture accounts `Dana` and `Marcus`
 * @category models
 */
export const TestAccount = LiteralKit(["Dana", "Marcus"]).annotate({ description: "A web fixture's test account" })
/** The decoded value of `TestAccount`. */
export type TestAccount = typeof TestAccount.Type
/** The encoded value of `TestAccount`, written out. */
export declare namespace TestAccount {
  /**
   * The input representation of `TestAccount`.
   *
   * @see {@link TestAccount} for the schema that checks the fixture accounts `Dana` and `Marcus`
   * @category models
   */
  export type Encoded = "Dana" | "Marcus"
}
/**
 * A web fixture's organization
 *
 * @see {@link TestOrganization.Encoded} for the fixture organizations `Prairie` and `Northline`
 * @category models
 */
export const TestOrganization = LiteralKit(["Prairie", "Northline"]).annotate({
  description: "A web fixture's organization"
})
/** The decoded value of `TestOrganization`. */
export type TestOrganization = typeof TestOrganization.Type
/** The encoded value of `TestOrganization`, written out. */
export declare namespace TestOrganization {
  /**
   * The input representation of `TestOrganization`.
   *
   * @see {@link TestOrganization} for the schema that checks the fixture organizations `Prairie` and `Northline`
   * @category models
   */
  export type Encoded = "Prairie" | "Northline"
}

const accountName = { Dana: "dana", Marcus: "marcus" } as const satisfies Record<TestAccount, string>
/** The organization names used in seeded IDs and session answers. */
export const organizationName = { Prairie: "prairie", Northline: "northline" } as const satisfies Record<
  TestOrganization,
  string
>

type FixtureMember = {
  readonly who: TestAccount
  readonly organization: TestOrganization
  /** Whether the site offers this member to import without a connection. */
  readonly offline?: boolean
}

/** The session's answer for a member using the fixture's default organization choices. */
export const signedInAs = (member: FixtureMember): string =>
  signedInWithMemberships({ ...member, memberships: organizations })

/** The session's answer for a member with explicit organization choices. */
export const signedInWithMemberships = ({
  who,
  organization,
  offline,
  memberships
}: FixtureMember & { readonly memberships: ReadonlyArray<OrganizationChoice> }): string =>
  sessionJson(
    Ready.make({
      email: Result.getOrThrow(AccountEmail.decodeResult(`${accountName[who]}@example.com`)),
      actor: Member.make({
        id: MemberId.make(`mem_${accountName[who]}`),
        name: DisplayName.make(accountName[who]),
        role: "admin",
        organizationId: OrganizationId.make(`org_${organizationName[organization]}`),
        organizationName: DisplayName.make(organizationName[organization])
      }),
      organizations: memberships,
      features: offline === true ? featuresWithOffline : features
    })
  )

const featuresWithAuthenticator = SignInFeatures.make({
  testAccounts: O.none(),
  authenticator: O.some(true),
  pwnedPasswordCheck: false,
  signUp: "Closed"
})

const noOrganizationAnswer = ({
  email,
  features: siteFeatures
}: {
  readonly email: string
  readonly features: SignInFeatures
}): string =>
  sessionJson(
    NoOrganization.make({
      email: Result.getOrThrow(AccountEmail.decodeResult(email)),
      organizations: [],
      features: siteFeatures
    })
  )

/** The session's answer when nobody is signed in, and when the account is in no organization. */
export const nobody = sessionJson(SignedOut.make({ features }))
/** The session's answer when the account named by `email` is in no organization. */
export const inNoOrganizationAs = (email: string): string => noOrganizationAnswer({ email, features })
/** The session's answer when the account named by `email` is in no organization on a site offering authenticator settings. */
export const inNoOrganizationWithAuthenticator = (email: string): string =>
  noOrganizationAnswer({ email, features: featuresWithAuthenticator })
export const inNoOrganization = inNoOrganizationAs("dana@example.com")
