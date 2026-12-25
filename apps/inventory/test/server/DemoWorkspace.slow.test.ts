/**
 * A real invitation ledger, model projection, Better Auth handler and session lookup on one workerd database.
 * Only the mailbox and the domain runtime are in memory. No address or live link leaves the test.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import type * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Cookies from "effect/http/Cookies"
import * as Headers from "effect/http/Headers"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1Binding } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { DemoEntry } from "@inventory/access-contract/Session/values/DemoEntry.value"
import { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import type { DemoTicket } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import type { DemoDeliveryShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { accessDeparture } from "@inventory/access-host/AccessDeparture"
import { demoClaims, demoInvitations } from "@inventory/access-host/DemoInvitations.adapter"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { signIn } from "@inventory/access-host/SignIn"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { AccessStoresD1 } from "@inventory/model-app/AccessHost"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"
import { authDatabaseOver, sessionsOver } from "@inventory/model-app/SignIn"

import { UsernameDirectoryMemory } from "../../src/server/UsernameDirectory.layer.ts"
import { CatalogTwins, TestDatabase, testSettings } from "./support/app.ts"

const site = new URL("https://inventory-review.example.test")
const encode = S.encodeEffect(S.fromJsonString(DemoEntry))

const reviewSite = Effect.gen(function* () {
  const database = yield* D1Binding
  const sessions = sessionsOver({
    auth: authDatabaseOver(Effect.succeed(database)),
    directory: MemberDirectoryD1,
    secureCookies: true
  })
  const hosted = yield* Layer.build(
    modelsOn({
      platform: InMemory.make().layer,
      sessions,
      catalogStores: CatalogTwins,
      accessStores: AccessStoresD1.pipe(Layer.provide(OrganizationMirror.none), Layer.provide(sessions)),
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey,
      demoClaims: demoClaims(database)
    }).pipe(Layer.provideMerge(sessions))
  )
  const { demoFounding } = Context.get(hosted, HostedModels)
  const { verdictOf } = Context.get(hosted, SessionLookup)
  const outbox = yield* Ref.make(O.none<DemoTicket>())
  const deliver: DemoDeliveryShape["deliver"] = ({ ticket }) => Ref.set(outbox, O.some(ticket))
  const invitations = demoInvitations({ database, origin: site.origin, delivery: { deliver } })
  const website = yield* Layer.build(
    signIn({
      database,
      production: false,
      rateLimit: false,
      backgroundTasks: O.none(),
      signInCodes: O.none(),
      configureReference: identity,
      demo: O.some({ site, invitations, founding: demoFounding, allows: () => true })
    }).pipe(Layer.provide(UsernameDirectoryMemory))
  )
  const auth = Context.get(website, BetterAuth)

  const spend = Effect.gen(function* () {
    const next = yield* Ref.getAndSet(outbox, O.none())
    const ticket = yield* Effect.fromOption(next)
    const body = yield* encode(DemoEntry.make({ ticket }))
    return yield* auth.handle(
      new Request(new URL("/api/auth" + demoPaths.redeem, site), {
        method: "POST",
        headers: { origin: site.origin, "content-type": "application/json" },
        body
      })
    )
  })
  const open = Effect.fnUntraced(function* (
    firstUse: boolean
  ): Effect.fn.Return<
    Member,
    Cause.NoSuchElementError | S.SchemaError | BetterAuthError | NotSignedIn | StorageUnavailable
  > {
    const response = yield* spend
    expect(response.status).toBe(200)
    const value: unknown = yield* Effect.promise(() => response.json())
    const receipt = yield* Effect.fromOption(DemoSession.decodeUnknownOption(value))
    expect(receipt.firstUse).toBe(firstUse)
    const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(response.headers.getSetCookie()))
    const verdict = yield* verdictOf(Headers.fromInput({ cookie }))
    expect(verdict.member.role).toBe("admin")
    expect(verdict.operator).toBe(false)
    expect(Member.key(verdict.member)).toBe(receipt.member)
    if (firstUse) {
      const registration = yield* auth.handle(
        new Request(new URL("/api/auth/passkey/generate-register-options", site), {
          headers: { cookie, origin: site.origin }
        })
      )
      expect(registration.status).toBe(200)
      const options: unknown = yield* Effect.promise(() => registration.json())
      expect(options).toMatchObject({ rp: { id: site.hostname } })
    }
    return verdict.member
  })
  return { invitations, open, spend, auth }
})

it.live(
  "founds distinct reviewer workspaces and reopens the first one through its real session",
  Effect.fnUntraced(
    function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const services = yield* Layer.build(TestDatabase)
      const { invitations, open, spend, auth } = yield* reviewSite.pipe(Effect.provideContext(services))
      const first = yield* AccountEmail.decodeEffect("delivered+amber@resend.dev")
      const second = yield* AccountEmail.decodeEffect("delivered+blue@resend.dev")
      const issuerId = UserId.make("user_demo_operator")
      yield* invitations.issue({ email: first, issuerId })
      const amber = yield* open(true)
      yield* invitations.issue({ email: second, issuerId })
      const blue = yield* open(true)
      expect(blue.organizationId).not.toBe(amber.organizationId)
      expect(blue.id).not.toBe(amber.id)
      yield* invitations.request(first)
      const returning = yield* open(false)
      expect(Member.key(returning)).toBe(Member.key(amber))

      const request = DepartureRequest.make({ organizationId: blue.organizationId, slug: blue.organizationId })
      const stores = yield* Drizzle.layer.pipe(
        Layer.merge(OrganizationRecordsD1),
        Layer.build,
        Effect.provideContext(services)
      )
      const closed = yield* Context.get(stores, OrganizationRecords).close(request)
      expect(closed).toBe(true)
      const context = Context.merge(services, stores)
      const sweep = yield* accessDeparture.pipe(Effect.provideContext(context))
      const claim = yield* departureRun.pipe(Effect.provideContext(context))
      const swept = yield* claim({ request, execute: ({ holder }) => sweep({ request, holder, children: [] }) })
      assertSome(swept, 0)
      yield* invitations.request(second)
      const signedIn = yield* spend
      expect(signedIn.status).toBe(200)
      const receipt: unknown = yield* Effect.promise(() => signedIn.json())
      expect(receipt).toEqual({ accountOnly: true })
      const cookie = Cookies.toCookieHeader(Cookies.fromSetCookie(signedIn.headers.getSetCookie()))
      const account = yield* auth.session(new globalThis.Headers({ cookie })).pipe(Effect.flatMap(Effect.fromOption))
      assertNone(account.activeOrganizationId)
    },
    // The model reads the site's signing secret when verdictOf checks each cookie.
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ ...testSettings, BETTER_AUTH_URL: site.origin, PWNED_PASSWORD_CHECK: "false" })
    )
  ),
  120_000
)
