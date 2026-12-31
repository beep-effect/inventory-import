import { describe, expect, it, layer } from "@effect/vitest"
import { assertExitFailure, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { D1Binding } from "@beep/d1/D1"
import { readerTags } from "@beep/locale/LocaleTag"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { SessionState, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { signIn } from "@inventory/access-host/SignIn"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import type { ViewRefusal } from "@inventory/catalog-contract/Assistant/View.read"
import { ViewOutcome } from "@inventory/catalog-contract/Assistant/View.read"
import { StagingOutcome } from "@inventory/catalog-contract/Staging/FileProblem.read"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { AccessReason, CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { Instant } from "@inventory/kernel/Text"

import type { TestFetch } from "./support/app.ts"
import {
  TestDatabase,
  answerAs,
  browser,
  logMark,
  loggedSince,
  settingsLayer,
  signInApp,
  signInStart,
  testSettings
} from "./support/app.ts"

// Sign-in end to end: real requests through the Worker's own composition (`makeApp`, the session identity, Better
// Auth's routes beside the HttpApi) on a real D1 database in workerd, with the migrations and the local test accounts
// applied. Nothing is stubbed. Better Auth's own origin check is on here too (`disableOriginCheck: false`), where it
// would otherwise skip itself under test.

const password = testAccountPassword

for (const level of ["Warn", "Error"]) {
  describe(`auth logging at ${level}`, () => {
    it.effect(
      "uses the app's log settings for startup and SDK diagnostics",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        // Building the HTTP handler starts auth. Capture that startup and the subsequent request in one window.
        const mark = yield* logMark
        const email = "unknown-member@example.test"
        const app = signInApp({
          ...signInStart,
          settings: { LOG_LEVEL: level, LOG_FORMAT: "json", BETTER_AUTH_SECRET: "" }
        })
        // Build this test's own app for the one request, and release it before the logs are read.
        const response = yield* Layer.build(app).pipe(
          Effect.flatMap((context) => browser("10.0.0.83").signIn(email).pipe(Effect.provideContext(context))),
          Effect.scoped
        )
        expect(response.status).toBe(401)
        const logs = yield* loggedSince(mark)
        const authWarnings = A.filter(
          Str.split("\n")(logs),
          (line) =>
            Str.includes("BETTER_AUTH_SECRET is not set")(line) ||
            Str.includes("Better Auth reported a diagnostic")(line)
        )
        expect(logs).not.toContain(email)
        if (level === "Warn") {
          expect(authWarnings).toEqual(
            expect.arrayContaining([
              expect.stringMatching(/"message":"BETTER_AUTH_SECRET is not set[^"]*","level":"WARN"/),
              expect.stringMatching(/"message":"Better Auth reported a diagnostic","level":"WARN"/)
            ])
          )
        } else {
          expect(authWarnings).toEqual([])
        }
      }),
      60000
    )
  })
}

// A write any editor may make and a viewer may not: the start of an upload, as the upload screen sends it.
const head = (fileName: string) => ({
  fileName,
  kind: "Csv",
  sheet: null,
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "Code" }],
  notes: []
})
const begin = (fileName: string) => ({ key: `key-${fileName}`, head: head(fileName), rowCount: 1, chunkCount: 1 })

/** Stores an organization with the account of `email` as its first admin, as an operator's founding leaves them. */
const foundFor = Effect.fnUntraced(function* (founded: {
  readonly email: string
  readonly name: string
  readonly slug: string
  readonly defaultLanguage: string | null
}): Effect.fn.Return<void, never, D1Binding> {
  const database = yield* D1Binding
  const organizationId = `org_${founded.slug}`
  const createdAt = "2026-12-01T00:00:00.000Z"
  yield* Effect.promise(() =>
    database.batch([
      database
        .prepare("INSERT INTO organization (id, name, slug, createdAt, defaultLanguage) VALUES (?, ?, ?, ?, ?)")
        .bind(organizationId, founded.name, founded.slug, createdAt, founded.defaultLanguage),
      database
        .prepare(
          `INSERT INTO member (id, organizationId, userId, name, role, createdAt)
            SELECT ?, ?, id, name, 'admin', ? FROM user WHERE email = ?`
        )
        .bind(`mem_${founded.slug}`, organizationId, createdAt, founded.email)
    ])
  )
})

// Starting workerd took 8.8 to 10.2 s on a busy machine: past Vitest's 10 s hook default.
layer(signInApp({ ...signInStart }), { timeout: "60 seconds" })("sign-in with Better Auth", (it) => {
  it.effect(
    "claims a case-insensitive username on the same account and refuses another member the same name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const dana = browser("10.0.0.91")
      const priya = browser("10.0.0.92")
      const visitor = browser("10.0.0.93")
      const path = "/api/auth/username/claim"
      const post = (body: unknown) => ({ method: "POST", body: O.some(body), extra: {} }) as const
      const get = { method: "GET", body: O.none(), extra: {} } as const
      const free = { previous: null }
      expect((yield* visitor.send(path, post({ ...free, username: "DANA.1" }))).status).toBe(401)
      yield* dana.signIn("dana@example-works.test")
      yield* priya.signIn("priya@example-works.test")
      expect((yield* dana.send(path, post({ ...free, username: "Da" }))).status).toBe(400)
      expect((yield* dana.send(path, post({ ...free, username: "Dana.1", name: "Other" }))).status).toBe(200)
      expect((yield* dana.send(path, post({ ...free, username: "dana.1" }))).status).toBe(200)
      expect((yield* priya.send(path, post({ ...free, username: "DANA.1" }))).status).toBe(409)
      expect((yield* priya.send(path, post({ ...free, username: "priya.nick" }))).status).toBe(200)
      expect((yield* dana.send(path, post({ previous: "Dana.1", username: "PRIYA.NICK" }))).status).toBe(409)
      const signed = yield* visitor.send("/api/auth/sign-in/username", post({ username: "DANA.1", password }))
      expect(signed.status).toBe(200)
      expect(signed.json).toMatchObject({
        user: { id: "usr_dana", name: "Dana Whitfield", email: "dana@example-works.test" }
      })
      expect((yield* dana.send(path, post({ previous: "Dana.1", username: "dana.new" }))).status).toBe(200)
      expect((yield* dana.send("/api/auth/username/current", get)).json).toEqual({ username: "dana.new" })
      expect((yield* visitor.send("/api/auth/sign-in/username", post({ username: "DANA.1", password }))).status).toBe(
        401
      )
      expect((yield* priya.send(path, post({ previous: "priya.nick", username: "DANA.1" }))).status).toBe(200)
      const reassigned = yield* visitor.send("/api/auth/sign-in/username", post({ username: "dana.1", password }))
      expect(reassigned.status).toBe(200)
      expect(reassigned.json).toMatchObject({ user: { email: "priya@example-works.test" } })
      const renamed = yield* visitor.send("/api/auth/sign-in/username", post({ username: "DANA.NEW", password }))
      expect(renamed.json).toMatchObject({ user: { id: "usr_dana", name: "Dana Whitfield" } })
      expect((yield* dana.signIn("dana@example-works.test")).status).toBe(200)
    })
  )

  it.effect(
    "resolves browser, organization and personal language and keeps the raw session private",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch | D1Binding> {
      const person = browser("10.0.0.81")
      const other = browser("10.0.0.82")
      const read = { method: "GET", body: O.none(), extra: { "accept-language": readerTags.english } } as const
      const save = { method: "PUT", body: O.some(readerTags.spanish), extra: {} } as const
      const session = "/api/v1/identity/session"
      const preference = "/api/v1/identity/language"
      expect((yield* person.send(preference, save)).status).toBe(401)
      expect((yield* person.send(session, read)).json).toMatchObject({ status: "SignedOut" })
      expect(
        (yield* person.send("/api/auth/sign-up/email", {
          method: "POST",
          body: O.some({ name: "Reader", email: "reader@example.test", timeZone: "aSia/toKyo", password }),
          extra: {}
        })).status
      ).toBe(200)
      const alone = yield* person.send(session, { ...read, extra: { "accept-language": readerTags.spanish } })
      expect(alone.json).toMatchObject({ status: "NoOrganization" })
      expect(alone.headers.get("content-language")).toBe(readerTags.spanish)
      expect((yield* person.send(preference, save)).status).toBe(401)
      yield* foundFor({
        email: "reader@example.test",
        name: "Readers",
        slug: "readers",
        defaultLanguage: readerTags.mexicanSpanish
      })
      expect((yield* person.send("/api/v1/imports/open", read)).headers.get("content-language")).toBe(
        readerTags.mexicanSpanish
      )
      expect((yield* other.signIn("priya@example-works.test")).status).toBe(200)
      expect((yield* other.send(preference, { ...save, body: O.some(readerTags.english) })).status).toBe(204)
      expect((yield* person.send(preference, save)).status).toBe(204)
      const own = yield* person.send(session, read)
      expect(own.headers.get("content-language")).toBe(readerTags.spanish)
      const sessionFields = yield* answerAs(own, S.Record(S.String, S.Unknown))
      expect(A.sort(R.keys(sessionFields), Order.String)).toEqual([
        "actor",
        "email",
        "features",
        "organizations",
        "status"
      ])
      expect(
        (yield* other.send(session, { ...read, extra: { "accept-language": readerTags.spanish } })).headers.get(
          "content-language"
        )
      ).toBe(readerTags.english)
      const raw = yield* person.send("/api/auth/get-session", read)
      expect(raw.json).toMatchObject({ user: { email: "reader@example.test", emailVerified: 0 } })
      expect(raw.json).not.toHaveProperty("user.language")
      expect(raw.json).not.toHaveProperty("user.timeZone")
    })
  )

  it.effect(
    "signs up a new person, who waits in no organization until one is founded for them, then is its admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch | D1Binding> {
      const ada = browser("10.0.0.1")
      const signUp = yield* ada.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some({
          name: "Ada Park",
          email: "ada@example.test",
          password: "a long enough password"
        }),
        extra: {}
      })
      expect(signUp.status).toBe(200)
      expect(signUp.json).toMatchObject({ user: { emailVerified: 0 } })
      const signUpCookieOption = signUp.setCookie
      assertTrue(O.isSome(signUpCookieOption), "expected signUpCookie to be present")
      const signUpCookie = signUpCookieOption.value
      expect(signUpCookie).toContain("HttpOnly")
      expect(signUpCookie).toContain("SameSite=Lax")

      const before = yield* ada.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(before.status).toBe(401)
      expect((yield* answerAs(before, NotSignedIn)).detail).toEqual(AccessReason.cases.NoOrganization.make({}))
      expect(
        (yield* ada.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })).json
      ).toMatchObject({
        status: "NoOrganization",
        email: "ada@example.test",
        organizations: []
      })

      yield* foundFor({ email: "ada@example.test", name: "Ada Works", slug: "ada-works", defaultLanguage: null })
      const me = yield* ada.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(me.json).toMatchObject({ name: "Ada Park", role: "admin", organizationName: "Ada Works" })
      // The stored membership reads back as a person: its `createdAt` decodes as an instant.
      const people = yield* ada.send("/api/v1/people", { method: "GET", body: O.none(), extra: {} })
      expect(people.status).toBe(200)
      expect(people.json).toMatchObject([{ name: "Ada Park", email: "ada@example.test", role: "admin" }])
      const first = yield* Effect.map(answerAs(people, S.Array(Person)), A.head)
      assertTrue(O.isSome(first), "expected Ada on the People page")
      yield* Instant.decodeUnknownEffect(first.value.joinedAt).pipe(Effect.orDie)
    })
  )

  it.effect(
    "refuses a short password and a second account for the same email",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const someone = browser("10.0.0.2")
      const short = yield* someone.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some({
          name: "Short",
          email: "short@example.test",
          password: "too-short"
        }),
        extra: {}
      })
      expect(short.status).toBe(400)
      const taken = yield* someone.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some({
          name: "Again",
          email: "priya@example-works.test",
          password: "a long enough password"
        }),
        extra: {}
      })
      expect(taken.status).toBe(422)
    })
  )

  it.effect(
    "answers the session once for the page: nobody, with the test accounts offered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const stranger = browser("10.0.0.20")
      const state = yield* stranger.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })
      expect(state.status).toBe(200)
      expect(state.json).toMatchObject({ status: "SignedOut", features: { pwnedPasswordCheck: false } })
      // Nobody is signed in: the answer has no email, actor or organizations to be null or empty.
      const sent = yield* answerAs(state, S.Record(S.String, S.Unknown))
      expect(A.sort(R.keys(sent), Order.String)).toEqual(["features", "status"])
      const signedOut = yield* answerAs(state, SignedOut)
      assertTrue(P.isNotNull(signedOut.features.testAccounts), "expected the test accounts offered")
      expect(signedOut.features.testAccounts.password).toBe(password)
      // Two organizations and all three roles, read from the database, in the order the page lists them.
      expect(signedOut.features.testAccounts.accounts).toEqual([
        {
          email: "dana@example-works.test",
          name: "Dana Whitfield",
          memberships: [
            { organizationName: "Example Works (test)", role: "admin" },
            { organizationName: "Sample Supply Co. (test)", role: "viewer" }
          ]
        },
        {
          email: "marcus@example-works.test",
          name: "Marcus Oyelaran",
          memberships: [{ organizationName: "Example Works (test)", role: "editor" }]
        },
        {
          email: "priya@example-works.test",
          name: "Priya Raman",
          memberships: [{ organizationName: "Example Works (test)", role: "viewer" }]
        },
        {
          email: "elena@sample-supply.test",
          name: "Elena Sokolova",
          memberships: [{ organizationName: "Sample Supply Co. (test)", role: "admin" }]
        },
        {
          email: "tom@sample-supply.test",
          name: "Tom Becker",
          memberships: [{ organizationName: "Sample Supply Co. (test)", role: "editor" }]
        }
      ])
    })
  )

  it.effect(
    "signs in a seeded person, whose session resolves to their member, organization and role",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const priya = browser("10.0.0.3")
      const wrong = yield* priya.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({
          email: "priya@example-works.test",
          password: "not the password"
        }),
        extra: {}
      })
      expect(wrong.status).toBe(401)
      assertNone(priya.cookie())

      expect((yield* priya.signIn("priya@example-works.test")).status).toBe(200)
      const me = yield* priya.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(me.json).toEqual({
        id: "mem_priya",
        name: "Priya Raman",
        role: "viewer",
        organizationId: "org_prairie",
        organizationName: "Example Works (test)"
      })
      expect(
        (yield* priya.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })).json
      ).toMatchObject({
        status: "Ready",
        email: "priya@example-works.test",
        actor: { id: "mem_priya" },
        organizations: [{ id: "org_prairie", memberId: "mem_priya", name: "Example Works (test)" }]
      })
    })
  )

  it.effect(
    "refuses a viewer every write, and an editor an admin action, on the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const priya = browser("10.0.0.4")
      yield* priya.signIn("priya@example-works.test")
      const write = yield* priya.send("/api/v1/imports/uploads", {
        method: "POST",
        body: O.some(begin("priya.csv")),
        extra: {}
      })
      expect(write.status).toBe(403)
      const writeRefused = yield* Forbidden.decodeUnknownEffect(write.json)
      expect(writeRefused.required).toBe("editor")
      const role = yield* priya.send("/api/v1/people/mem_priya/role", {
        method: "POST",
        body: O.some({ role: "admin" }),
        extra: {}
      })
      expect(role.status).toBe(403)

      // An editor may write, but may not make themselves an admin: the People route refuses it, and Better Auth's own
      // role route is closed.
      const marcus = browser("10.0.0.5")
      yield* marcus.signIn("marcus@example-works.test")
      expect(
        (yield* marcus.send("/api/v1/imports/uploads", {
          method: "POST",
          body: O.some(begin("marcus.csv")),
          extra: {}
        })).status
      ).toBe(200)
      const promote = yield* marcus.send("/api/v1/people/mem_marcus/role", {
        method: "POST",
        body: O.some({ role: "admin" }),
        extra: {}
      })
      expect(promote.status).toBe(403)
      const pluginPromote = yield* marcus.send("/api/auth/organization/update-member-role", {
        method: "POST",
        body: O.some({
          memberId: "mem_marcus",
          role: "admin"
        }),
        extra: {}
      })
      expect(pluginPromote.status).toBe(404)
      expect(
        (yield* Effect.flatMap(
          marcus.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} }),
          answerAs(Member)
        )).role
      ).toBe("editor")
    })
  )

  it.effect(
    "keeps one organization's people and data from another's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const dana = browser("10.0.0.6")
      yield* dana.signIn("dana@example-works.test")
      const begun = yield* dana.send("/api/v1/imports/uploads", {
        method: "POST",
        body: O.some(begin("example-works-only.csv")),
        extra: {}
      })
      const started = yield* Effect.orDie(
        S.decodeUnknownEffect(S.Struct({ id: ImportId }).pipe(StagingOutcome, S.toCodecJson))(begun.json)
      )
      assertTrue(Result.isSuccess(started), "expected the upload to begin")
      const id = started.success.id
      yield* dana.send(`/api/v1/imports/uploads/${id}/chunks`, {
        method: "PUT",
        body: O.some({
          seq: 0,
          rows: [{ rowNumber: 2, cells: [{ text: "X-1" }] }]
        }),
        extra: {}
      })
      expect(
        (yield* dana.send(`/api/v1/imports/uploads/${id}/finish`, { method: "POST", body: O.none(), extra: {} })).status
      ).toBe(200)
      expect((yield* dana.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} })).json).toContainEqual(
        expect.objectContaining({
          action: "UploadedAFile",
          actionLabel: "Uploaded a file",
          detail: expect.stringContaining("example-works-only.csv")
        })
      )

      const tom = browser("10.0.0.7")
      yield* tom.signIn("tom@sample-supply.test")
      const recent = yield* tom.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} })
      expect(recent.json).not.toContainEqual(expect.objectContaining({ action: "UploadedAFile" }))
      expect(
        (yield* tom.send("/api/v1/imports/open", { method: "GET", body: O.none(), extra: {} })).json
      ).toMatchObject({ imports: [], older: 0 })
      expect((yield* tom.send(`/api/v1/imports/${id}`, { method: "GET", body: O.none(), extra: {} })).status).toBe(404)
      const people = yield* tom.send("/api/v1/identity/members", { method: "GET", body: O.none(), extra: {} })
      expect(people.json).toMatchObject([
        { organizationId: "org_northline" },
        { organizationId: "org_northline" },
        { organizationId: "org_northline" }
      ])

      // Choosing another organization is checked on the server: Tom is not a member of Example Works. (Better Auth also
      // clears his active organization; he then acts in his earliest one, still Sample Supply.)
      const bySlug = yield* tom.send("/api/auth/organization/set-active", {
        method: "POST",
        body: O.some({ organizationSlug: "org_prairie", data: { organizationId: "org_northline" } }),
        extra: {}
      })
      expect(bySlug.status).toBe(400)
      const switched = yield* tom.send("/api/auth/organization/set-active", {
        method: "POST",
        body: O.some({ organizationId: "org_prairie" }),
        extra: {}
      })
      expect(switched.status).toBe(403)
      expect(
        (yield* Effect.flatMap(
          tom.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} }),
          answerAs(Member)
        )).organizationId
      ).toBe("org_northline")
      expect(
        (yield* tom.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} })).json
      ).not.toContainEqual(expect.objectContaining({ action: "UploadedAFile" }))

      // A header naming another member changes nothing: only the session decides who acts.
      const spoof = yield* tom.send("/api/v1/identity/me", {
        method: "GET",
        body: O.none(),
        extra: { "x-acting-as": "mem_dana" }
      })
      expect((yield* answerAs(spoof, Member)).id).toBe("mem_tom")
    })
  )

  it.effect(
    "switches a person in two organizations, with the role they have in each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const dana = browser("10.0.0.8")
      yield* dana.signIn("dana@example-works.test")
      expect(
        (yield* dana.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })).json
      ).toMatchObject({
        role: "admin",
        organizationId: "org_prairie"
      })
      expect(
        (yield* dana.send("/api/auth/organization/set-active", {
          method: "POST",
          body: O.some({ organizationId: "org_northline" }),
          extra: {}
        })).status
      ).toBe(200)
      expect(
        (yield* dana.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })).json
      ).toMatchObject({
        status: "Ready",
        actor: { role: "viewer", organizationId: "org_northline" },
        organizations: [
          { id: "org_prairie", memberId: "mem_dana", name: "Example Works (test)" },
          { id: "org_northline", memberId: "mem_dana_northline", name: "Sample Supply Co. (test)" }
        ]
      })
      expect(
        (yield* dana.send("/api/v1/imports/uploads", {
          method: "POST",
          body: O.some(begin("dana-sample-supply.csv")),
          extra: {}
        })).status
      ).toBe(403)
    })
  )

  it.effect(
    "refuses what a page sends for its member once somebody else is signed in in the same browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const tabs = browser("10.0.0.22")
      yield* tabs.signIn("dana@example-works.test")
      const dana = { "x-page-member": "mem_dana/org_prairie" }
      expect(
        (yield* Effect.flatMap(
          tabs.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: dana }),
          answerAs(Member)
        )).id
      ).toBe("mem_dana")
      // Marcus signs in in another tab: the browser's one cookie is his now.
      yield* tabs.signIn("marcus@example-works.test")
      const write = yield* tabs.send("/api/v1/imports/uploads", {
        method: "POST",
        body: O.some(begin("pressed-by-dana.csv")),
        extra: dana
      })
      const read = yield* tabs.send("/api/v1/imports/open", { method: "GET", body: O.none(), extra: dana })
      expect([write.status, read.status]).toEqual([401, 401])
      const refused = yield* NotSignedIn.decodeUnknownEffect(write.json)
      expect(refused.reason).toBe("This page was opened for somebody else than is signed in now. Load the page again.")
      // Nothing of hers was made as him, and his own page is served as before.
      const his = { "x-page-member": "mem_marcus/org_prairie" }
      expect(
        (yield* tabs.send("/api/v1/activity", { method: "GET", body: O.none(), extra: his })).json
      ).not.toContainEqual(expect.objectContaining({ detail: expect.stringContaining("pressed-by-dana.csv") }))
      expect(
        (yield* Effect.flatMap(
          tabs.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} }),
          answerAs(Member)
        )).id
      ).toBe("mem_marcus")
      // Dana's own switch of organization: her page for the organization she left is refused there too.
      const again = browser("10.0.0.23")
      yield* again.signIn("dana@example-works.test")
      yield* again.send("/api/auth/organization/set-active", {
        method: "POST",
        body: O.some({ organizationId: "org_northline" }),
        extra: {}
      })
      expect((yield* again.send("/api/v1/imports/open", { method: "GET", body: O.none(), extra: dana })).status).toBe(
        401
      )
    })
  )

  it.effect(
    "refuses a rename through Better Auth's update-user, so a name cannot change under a decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const dana = browser("10.0.0.21")
      yield* dana.signIn("dana@example-works.test")
      const before = yield* dana.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(
        (yield* dana.send("/api/auth/update-user", {
          method: "POST",
          body: O.some({ name: "Someone Else" }),
          extra: {}
        })).status
      ).toBe(404)
      expect((yield* dana.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })).json).toEqual(
        before.json
      )
    })
  )

  it.effect(
    "signs out, and the session ends at once: the old cookie no longer works anywhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const elena = browser("10.0.0.9")
      yield* elena.signIn("elena@sample-supply.test")
      const held = elena.cookie()
      assertTrue(O.isSome(held), "expected a session cookie")
      const cookie = held.value
      expect((yield* elena.send("/api/auth/sign-out", { method: "POST", body: O.some({}), extra: {} })).status).toBe(
        200
      )
      // Another tab still holds the old cookie: its next request is refused (no cookie cache keeps it alive).
      const otherTab = browser("10.0.0.9")
      const replay = yield* otherTab.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: { cookie } })
      expect(replay.status).toBe(401)
    })
  )

  it.effect(
    "answers a request with no session with the typed 401, whatever header it sends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const stranger = browser("10.0.0.10")
      const me = yield* stranger.send("/api/v1/identity/me", {
        method: "GET",
        body: O.none(),
        extra: { "x-acting-as": "mem_dana" }
      })
      expect(me.status).toBe(401)
      const notSignedIn = yield* NotSignedIn.JsonValue.encodeEffect(
        NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      )
      expect(me.json).toEqual(notSignedIn)
      expect(
        (yield* stranger.send("/api/v1/identity/members", { method: "GET", body: O.none(), extra: {} })).status
      ).toBe(401)
      expect(
        (yield* stranger.send("/api/v1/imports/uploads", {
          method: "POST",
          body: O.some(begin("stranger.csv")),
          extra: {}
        })).status
      ).toBe(401)
    })
  )

  it.effect(
    "answers the table assistant for any signed-in member, by the rules with no key, writing nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ViewRefusal, TestFetch> {
      const priya = browser("10.0.0.14")
      yield* priya.signIn("priya@example-works.test")
      const before = (yield* Effect.flatMap(
        priya.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} }),
        answerAs(AuditTrail)
      )).length
      const view = yield* priya.send("/api/v1/assistant/view", {
        method: "POST",
        body: O.some({
          prompt: "sort by name",
          table: "Items",
          columns: [
            { id: "name", label: "Name", type: "Text", sortable: true, hideable: false, operators: [], values: [] }
          ],
          searchable: false
        }),
        extra: {}
      })
      expect(view.status).toBe(200)
      const answer = yield* ViewOutcome.JsonValue.decodeUnknownEffect(view.json).pipe(Effect.flatMap(Effect.fromResult))
      expect(AnsweredBy.guards.Rules(answer.answeredBy)).toBe(true)
      expect(answer.changes).toMatchObject([{ kind: "Sort", column: "name", direction: "Asc" }])
      expect(
        (yield* Effect.flatMap(
          priya.send("/api/v1/activity", { method: "GET", body: O.none(), extra: {} }),
          answerAs(AuditTrail)
        )).length
      ).toBe(before)
    })
  )

  it.effect(
    "refuses sign-in and sign-out sent from another site, and a foreign callback address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      // Our check, before Better Auth's: a sign-in the browser says came from another site.
      const elsewhere = browser("10.0.0.15")
      const crossSite = yield* elsewhere.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({ email: "dana@example-works.test", password }),
        extra: { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" }
      })
      expect(crossSite.status).toBe(403)
      // The answer is the typed refusal: it decodes as one, or the test stops here.
      yield* CrossSiteRequest.decodeUnknownEffect(crossSite.json)
      assertNone(elsewhere.cookie())
      // Better Auth's own checks, on under test: a callback to another origin is refused...
      const callback = yield* browser("10.0.0.16").send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({
          email: "dana@example-works.test",
          password,
          callbackURL: "https://elsewhere.example/after"
        }),
        extra: {}
      })
      expect([callback.status, callback.json]).toMatchObject([403, { code: "INVALID_CALLBACK_URL" }])
      // ...and a request carrying the session cookie with no origin at all (a script, not our page) is refused too.
      const dana = browser("10.0.0.17")
      yield* dana.signIn("dana@example-works.test")
      const bare = yield* dana.send("/api/auth/sign-out", {
        method: "POST",
        body: O.some({}),
        extra: { origin: "", "sec-fetch-site": "" }
      })
      expect([bare.status, bare.json]).toMatchObject([403, { code: "MISSING_OR_NULL_ORIGIN" }])
      // A write to the app's own API carrying a valid cookie, from another site: refused before identity.
      const write = yield* dana.send("/api/v1/imports/uploads", {
        method: "POST",
        body: O.some(begin("forged.csv")),
        extra: {
          origin: "https://elsewhere.example",
          "sec-fetch-site": "cross-site"
        }
      })
      expect(write.status).toBe(403)
      yield* CrossSiteRequest.decodeUnknownEffect(write.json)
    })
  )

  it.effect(
    "limits sign-in attempts from one address to 10 a minute",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const guesser = browser("10.0.0.11")
      const statuses = yield* Effect.forEach(
        A.range(0, 10),
        (attempt) =>
          guesser
            .send("/api/auth/sign-in/email", {
              method: "POST",
              body: O.some({
                email: "dana@example-works.test",
                password: `guess number ${attempt}`
              }),
              extra: {}
            })
            .pipe(Effect.map((answer) => answer.status)),
        { concurrency: 1 }
      )
      expect(A.every(A.take(statuses, 10), (status) => status === 401)).toBe(true)
      expect(statuses[10]).toBe(429)
      // Another address is not affected.
      expect((yield* browser("10.0.0.12").signIn("dana@example-works.test")).status).toBe(200)
    })
  )
})

layer(signInApp({ ...signInStart, production: true }), { timeout: "60 seconds" })("a production build", (it) => {
  it.effect(
    "sets Secure, __Secure- prefixed, HttpOnly cookies and offers no test accounts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const marcus = browser("10.1.0.1")
      const signIn = yield* marcus.signIn("marcus@example-works.test")
      expect(signIn.status).toBe(200)
      expect(signIn.json).toMatchObject({ user: { emailVerified: 1 } })
      const signInCookieOption = signIn.setCookie
      assertTrue(O.isSome(signInCookieOption), "expected signInCookie to be present")
      const signInCookie = signInCookieOption.value
      expect(signInCookie).toMatch(/^__Secure-inventory\.session_token=/)
      expect(signInCookie).toContain("Secure")
      expect(signInCookie).toContain("HttpOnly")
      expect(signInCookie).toContain("SameSite=Lax")
      const state = yield* browser("10.1.0.2").send("/api/v1/identity/session", {
        method: "GET",
        body: O.none(),
        extra: {}
      })
      expect((yield* answerAs(state, SessionState)).features).toEqual({
        testAccounts: null,
        discord: false,
        linkedAccounts: true,
        connectedApps: true,
        pwnedPasswordCheck: false,
        signUp: "Closed"
      })
    })
  )
})

layer(settingsLayer({ ...testSettings, BETTER_AUTH_SECRET: "" }), { timeout: "60 seconds" })(
  "without BETTER_AUTH_SECRET",
  (it) => {
    it.effect(
      "a production build refuses to start, and says how to set one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const started = yield* Effect.gen(function* () {
          return signIn({
            database: yield* D1Binding,
            production: true,
            backgroundTasks: O.none(),
            rateLimit: true,
            signInCodes: O.none(),
            configureReference: identity
          })
        }).pipe(Layer.unwrap, Layer.provide(TestDatabase), Layer.build, Effect.scoped, Effect.exit)
        assertTrue(Exit.isFailure(started), "expected failureCause to be present")
        const failureCause = started.cause
        assertExitFailure(started, failureCause)
        expect(String(started.cause)).toContain(
          "BETTER_AUTH_SECRET is not set. Set it with `wrangler secret put BETTER_AUTH_SECRET`"
        )
      })
    )
  }
)

layer(signInApp({ ...signInStart, settings: { BETTER_AUTH_URL: "https://app.example.test" } }), {
  timeout: "60 seconds"
})("with BETTER_AUTH_URL set", (it) => {
  it.effect(
    "trusts that origin only, and its https makes the cookies Secure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const there = { origin: "https://app.example.test" }
      const dana = browser("10.2.0.1")
      const signIn = yield* dana.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({ email: "dana@example-works.test", password, callbackURL: "https://app.example.test/after" }),
        extra: there
      })
      expect(signIn.status).toBe(200)
      expect(signIn.json).toMatchObject({ user: { emailVerified: 1 } })
      const signInCookieOption = signIn.setCookie
      assertTrue(O.isSome(signInCookieOption), "expected signInCookie to be present")
      const signInCookie = signInCookieOption.value
      expect(signInCookie).toMatch(/^__Secure-inventory\.session_token=.*; Secure/)
      // A callback to anywhere else, and a sign-out from the address the request reached (not the configured one).
      const elsewhere = yield* browser("10.2.0.2").send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({ email: "dana@example-works.test", password, callbackURL: "https://elsewhere.example/after" }),
        extra: there
      })
      expect([elsewhere.status, elsewhere.json]).toMatchObject([403, { code: "INVALID_CALLBACK_URL" }])
      const fromHere = yield* dana.send("/api/auth/sign-out", { method: "POST", body: O.some({}), extra: {} })
      expect([fromHere.status, fromHere.json]).toMatchObject([403, { code: "INVALID_ORIGIN" }])
      expect((yield* dana.send("/api/auth/sign-out", { method: "POST", body: O.some({}), extra: there })).status).toBe(
        200
      )
    })
  )
})
