/**
 * Tests of {@link SessionLookupLive} for every model's `Session` middleware, using the twins from
 * {@link MemberDirectory} and sessions from {@link BetterAuthTest}: who a session acts as, the page that names
 * somebody else, the minute a verdict is trusted for, and whether a member is still in the organization a
 * guarded read asks about. Before founding, the model's Worker uses {@link SessionLookupOnBinding} to check
 * whether the caller is a named operator by session or MCP bearer token.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as Headers from "effect/http/Headers"
import * as TestClock from "effect/testing/TestClock"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import { AuthEmail, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { AccessMemoryRef, MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { authRowsBy } from "@inventory/access-host/AccessTest"
import { SessionLookupLive, SessionLookupOnBinding, foundingIssuerHeader } from "@inventory/access-host/SessionLookup"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionVerdict } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { dana, danaAccount, danaMembership, danaSession, sevenDayExpiry } from "./support/dana.ts"

const membership: {
  (removed: boolean): (member: Member) => MemoryMembership
  (member: Member, removed: boolean): MemoryMembership
} = dual(2, (member: Member, removed: boolean): MemoryMembership =>
  MemoryMembership.make({
    member,
    link: removed
      ? MembershipLink.cases.Removed.make({})
      : MembershipLink.cases.Linked.make({ userId: UserId.make(`usr_${member.id}`) }),
    joinedAt: O.none()
  })
)

const elena = Member.make({
  id: MemberId.make("mem_elena"),
  name: "Elena Sokolova",
  role: "admin",
  organizationId: OrganizationId.make("org_northline"),
  organizationName: "Sample Supply Co. (test)"
})
/** {@link membership} marks Priya as removed from Example Works, keeping her row without an account as on D1. */
const priya = Member.make({
  id: MemberId.make("mem_priya"),
  name: "Priya Raman",
  role: "viewer",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

const twins = MemberDirectory.memory.pipe(
  Layer.provide(
    AccessMemoryRef.seeded({
      accounts: [danaAccount],
      memberships: [danaMembership, membership(elena, false), membership(priya, true)]
    })
  )
)

const lookupOver = (auth: Layer.Layer<BetterAuth>) => SessionLookupLive.pipe(Layer.provide(Layer.merge(twins, auth)))

const danaSignedIn = BetterAuthTest.signedIn(danaSession(sevenDayExpiry))

const verdictOf = (headers: Headers.Headers) => Effect.flatMap(SessionLookup, (sessions) => sessions.verdictOf(headers))

layer(lookupOver(BetterAuthTest.signedOut))("nobody signed in", (it) => {
  it.effect(
    "is refused with the sentence to sign in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
      const refused = yield* Effect.flip(verdictOf(Headers.empty))
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    })
  )
})

layer(lookupOver(danaSignedIn))("Dana signed in at Example Works", (it) => {
  it.effect(
    "acts as Dana, trusted for one minute from the verdict",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      yield* TestClock.adjust(Duration.minutes(2))
      const verdict = yield* verdictOf(Headers.empty)
      expect(verdict.member).toEqual(dana)
      expect(DateTime.formatIso(verdict.until)).toBe("1970-01-01T00:03:00.000Z")
    })
  )

  it.effect(
    "acts as Dana when the page names Dana",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const verdict = yield* verdictOf(Headers.fromInput(R.singleton(pageMemberHeader, "mem_dana/org_prairie")))
      expect(verdict.member.id).toBe("mem_dana")
    })
  )

  it.effect(
    "refuses Dana's member ID when the page names the wrong organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
      const refused = yield* Effect.flip(
        verdictOf(Headers.fromInput(R.singleton(pageMemberHeader, "mem_dana/org_northline")))
      )
      expect(refused).toEqual(
        NotSignedIn.make({
          detail: AccessReason.cases.AnotherMember.make({}),
          cause: "AnotherMember"
        })
      )
    })
  )

  it.effect(
    "refuses a page opened for somebody else, whatever the cookie says, and says it was another member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
      const refused = yield* Effect.flip(
        verdictOf(Headers.fromInput(R.singleton(pageMemberHeader, "mem_elena/org_northline")))
      )
      expect(refused).toEqual(
        NotSignedIn.make({
          detail: AccessReason.cases.AnotherMember.make({}),
          cause: "AnotherMember"
        })
      )
    })
  )

  // A header that is not a member's key at all (empty, spaced, with no organization) names no member's page: refused
  // as a page opened for somebody else, as the text compared with Dana's key always was.
  for (const [named, text] of [
    ["an empty text", ""],
    ["Dana's key after a space", " mem_dana/org_prairie"],
    ["Dana's key before a space", "mem_dana/org_prairie "],
    ["Dana's id alone", "mem_dana"],
    ["Dana's key with a third part", "mem_dana/org_prairie/x"]
  ] as const) {
    it.effect(
      `refuses a page that names ${named}, which is no member's key, as another member's`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
        const refused = yield* Effect.flip(verdictOf(Headers.fromInput(R.singleton(pageMemberHeader, text))))
        expect(refused).toEqual(
          NotSignedIn.make({
            detail: AccessReason.cases.AnotherMember.make({}),
            cause: "AnotherMember"
          })
        )
      })
    )
  }

  it.effect(
    "knows a member still in their organization, with their record as it is now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, SessionLookup> {
      const sessions = yield* SessionLookup
      const found = yield* sessions.memberNow({ id: dana.id, organizationId: dana.organizationId })
      assertSome(found, dana)
    })
  )

  it.effect(
    "finds nobody for a member asked about in another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, SessionLookup> {
      const sessions = yield* SessionLookup
      const found = yield* sessions.memberNow({ id: elena.id, organizationId: dana.organizationId })
      assertNone(found)
    })
  )

  it.effect(
    "finds nobody for a member removed from the organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, SessionLookup> {
      const sessions = yield* SessionLookup
      const found = yield* sessions.memberNow({ id: priya.id, organizationId: priya.organizationId })
      assertNone(found)
    })
  )
})

layer(
  lookupOver(
    BetterAuthTest.signedIn(
      AuthSession.make({
        userId: AuthUserId.make("usr_nobody"),
        email: Result.getOrThrow(AuthEmail.decodeResult("nobody@example.com")),
        activeOrganizationId: O.none(),
        expiresAt: DateTime.makeUnsafe("1970-01-08T00:00:00.000Z")
      })
    )
  )
)("a person in no organization", (it) => {
  it.effect(
    "is refused with the sentence to join one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
      const refused = yield* Effect.flip(verdictOf(Headers.empty))
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.NoOrganization.make({}) }))
    })
  )
})

layer(lookupOver(BetterAuthTest.signedIn(danaSession(DateTime.makeUnsafe("1970-01-01T00:00:20.000Z")))))(
  "Dana's session ending before the verdict's minute",
  (it) => {
    it.effect(
      "is trusted until the session ends, not for the whole minute",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        yield* TestClock.adjust(Duration.seconds(5))
        const verdict = yield* verdictOf(Headers.empty)
        expect(verdict.member).toEqual(dana)
        expect(DateTime.formatIso(verdict.until)).toBe("1970-01-01T00:00:20.000Z")
      })
    )
  }
)

const operatorOf = (headers: Headers.Headers) =>
  Effect.flatMap(SessionLookup, (sessions) => sessions.operatorOf(headers))

/** Dana's session, her account's row read back with its email verified or not, as Better Auth's adapter stores it. */
const danaVerified = (emailVerified: boolean | 0 | 1): Layer.Layer<BetterAuth> =>
  authRowsBy(() => Effect.succeedSome({ emailVerified })).pipe(Layer.provide(danaSignedIn))

/** The lookup over Dana's session as `auth` reads it, with the operator list the Worker is bound to. */
const lookupNaming = ({ operators, auth }: { readonly operators: string; readonly auth: Layer.Layer<BetterAuth> }) =>
  lookupOver(auth).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ AUTH_OPERATOR_EMAILS: operators })))
  )

layer(lookupNaming({ operators: danaAccount.email, auth: danaVerified(true) }))(
  "Dana signed in, and named on the operator list",
  (it) => {
    it.effect(
      "is an operator, as her account",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const operator = yield* operatorOf(Headers.empty)
        assertSome(operator, UserId.make(danaAccount.userId))
        const verdict = yield* verdictOf(Headers.empty)
        expect(verdict.operator).toBe(true)
      })
    )
  }
)

layer(lookupNaming({ operators: danaAccount.email, auth: danaVerified(1) }))(
  "Dana signed in, named, and her email verified as the bit D1 stores",
  (it) => {
    it.effect(
      "is an operator, as her account",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const operator = yield* operatorOf(Headers.empty)
        assertSome(operator, UserId.make(danaAccount.userId))
      })
    )
  }
)

layer(lookupNaming({ operators: danaAccount.email, auth: danaVerified(false) }))(
  "Dana signed in and named on the operator list, her email never verified",
  (it) => {
    it.effect(
      "is no operator: a listed email nobody verified names nobody",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const operator = yield* operatorOf(Headers.empty)
        assertNone(operator)
        const verdict = yield* verdictOf(Headers.empty)
        expect(verdict.operator).toBe(false)
      })
    )
  }
)

layer(lookupNaming({ operators: danaAccount.email, auth: danaSignedIn }))(
  "Dana signed in and named, her account's row not found",
  (it) => {
    it.effect(
      "is no operator",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const operator = yield* operatorOf(Headers.empty)
        assertNone(operator)
      })
    )
  }
)

layer(lookupNaming({ operators: "someone.else@example.com", auth: danaVerified(true) }))(
  "Dana signed in, and not on the operator list",
  (it) => {
    it.effect(
      "is no operator",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const operator = yield* operatorOf(Headers.empty)
        assertNone(operator)
      })
    )
  }
)

layer(lookupOver(BetterAuthTest.signedOut))("nobody signed in, asked for an operator", (it) => {
  it.effect(
    "is refused with the sentence to sign in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, O.Option<UserId>, SessionLookup> {
      const refused = yield* Effect.flip(operatorOf(Headers.empty))
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    })
  )
})

const issuer = "https://inventory.example"
type Bearer = NonNullable<BetterAuthShape["mcpBearer"]>
const verify: Bearer["verify"] = dual(2, (request: Request, options: Parameters<Bearer["verify"]>[1]) =>
  Effect.succeed(
    request.headers.get("authorization") === "Bearer dana" &&
      options.issuer === issuer &&
      options.audience === `${issuer}/mcp` &&
      options.scope === "items:read"
      ? McpBearerVerdict.Verified({
          claims: {
            sub: danaAccount.userId,
            email: danaAccount.email,
            organization_id: dana.organizationId,
            client_id: "cli"
          }
        })
      : McpBearerVerdict.Rejected({ response: new Response(null, { status: 401 }) })
  )
)

const bearerLookup = (input: {
  readonly binding: boolean
  readonly consent: boolean
  readonly verified: boolean
  readonly operators: string
}) => {
  const consentStands: Bearer["consentStands"] = (query) =>
    Effect.succeed(
      input.consent &&
        query.userId === danaAccount.userId &&
        query.referenceId === dana.organizationId &&
        query.clientId === "cli"
    )
  const mcpBearer: BetterAuthShape["mcpBearer"] = {
    issuer: input.binding ? "http://127.0.0.1" : issuer,
    verify,
    consentStands
  }
  const auth = Layer.effect(
    BetterAuth,
    BetterAuth.pipe(Effect.map((base) => BetterAuth.of(Struct.assign(base, { mcpBearer }))))
  ).pipe(Layer.provide(danaVerified(input.verified)))
  return (input.binding ? SessionLookupOnBinding : SessionLookupLive).pipe(
    Layer.provide(Layer.merge(twins, auth)),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ AUTH_OPERATOR_EMAILS: input.operators })))
  )
}

const listed = { operators: danaAccount.email, verified: true, consent: true, binding: false }
const grant = { authorization: "Bearer dana" }
for (const binding of [false, true]) {
  layer(bearerLookup({ ...listed, binding }))(
    binding ? "the model's operator bearer" : "the site's operator bearer",
    (it) => {
      it.effect(
        "requires the configured issuer and refuses mixed credentials or a failed bearer despite a valid session",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
          const headers = { ...grant, [foundingIssuerHeader]: binding ? issuer : "https://forged.example" }
          const bearer = yield* operatorOf(Headers.fromInput(headers))
          const mixed = yield* operatorOf(Headers.fromInput({ ...headers, cookie: "session=browser" }))
          const unknown = yield* operatorOf(Headers.fromInput({ ...headers, authorization: "Bearer unknown" }))
          assertSome(bearer, UserId.make(danaAccount.userId))
          assertNone(mixed)
          assertNone(unknown)
          if (binding) {
            const unstated = yield* operatorOf(Headers.fromInput(grant))
            assertNone(unstated)
          }
        })
      )
    }
  )
}
for (const [reason, settings] of [
  ["consent revoked", { ...listed, consent: false }],
  ["unverified email", { ...listed, verified: false }],
  ["unlisted member", { ...listed, operators: "other@example.com" }]
] as const) {
  layer(bearerLookup(settings))(reason, (it) => {
    it.effect(
      "finds no operator for a signed grant",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
        const found = yield* operatorOf(Headers.fromInput(grant))
        assertNone(found)
      })
    )
  })
}
