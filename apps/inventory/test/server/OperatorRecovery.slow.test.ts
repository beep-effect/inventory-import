/**
 * Operator recovery goes through the trial browser handler and the deployed PostgreSQL migrations.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { assert, expect, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { betterAuth } from "better-auth"
import { applySetCookies } from "better-auth/cookies"
import type { Pool } from "pg"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { D1Binding } from "@beep/d1/D1"
import { JsonValue } from "@beep/schema/Wire"

import { trialSignIn } from "@inventory/access-host/TrialSignIn"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { TestDatabase, settingsLayer, testOrigin, testSettings } from "./support/app.ts"
import { applyTrialMigrations } from "./support/scim/migrations.ts"

const operatorEmail = "operator@example.test"
const memberEmail = "member@example.test"
const password = "a-password-for-the-recovery-fixture"
const operationId = "a55d7f83-59d6-463f-9542-41db49c7c575"
const jsonText = (value: S.Json) => JsonValue.FromJson.encodeEffect(value).pipe(Effect.orDie)

// Only account creation uses the setup API. Every browser session is issued by the trial handler.
const createAccountOn = (pool: Pool) => {
  const setup = betterAuth({
    database: pool,
    baseURL: testOrigin,
    secret: testSettings.BETTER_AUTH_SECRET,
    emailAndPassword: { enabled: true },
    advanced: { cookiePrefix: "inventory" }
  })
  return (account: { readonly name: string; readonly email: string }) =>
    Effect.promise(() => setup.api.signUpEmail({ body: { ...account, password } })).pipe(
      Effect.map((reply) => reply.user.id)
    )
}

const trialBrowser = (auth: BetterAuthShape) => {
  const jar = new Headers({ origin: testOrigin, "content-type": "application/json" })
  const send = (request: { readonly path: string; readonly init: RequestInit }) =>
    auth
      .handle(new Request(testOrigin + "/api/auth/" + request.path, { ...request.init, headers: jar }))
      .pipe(Effect.tap((response) => Effect.sync(() => applySetCookies(jar, response.headers.getSetCookie()))))
  const post = (request: { readonly path: string; readonly body: S.Json }) =>
    jsonText(request.body).pipe(
      Effect.flatMap((text) => send({ path: request.path, init: { method: "POST", body: text } }))
    )
  const signIn = (email: string) =>
    post({ path: "sign-in/email", body: { email, password } }).pipe(
      Effect.map((response) => {
        expect(response.status).toBe(200)
        const cookie = jar.get("cookie")
        assert.isNotNull(cookie, "signing in set no session cookie")
        return cookie
      })
    )
  const list = () =>
    send({ path: "browser-accounts/list", init: { method: "GET" } }).pipe(
      Effect.tap((response) => Effect.sync(() => expect(response.status).toBe(200))),
      Effect.flatMap((response) =>
        Effect.promise(() => response.text()).pipe(Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Json))))
      )
    )
  const select = (input: { readonly current: string; readonly account: string }) =>
    post({ path: "browser-accounts/select", body: input })
  const remaining = () =>
    send({ path: "browser-accounts/remaining", init: { method: "GET" } }).pipe(
      Effect.tap((response) => Effect.sync(() => expect(response.status).toBe(200))),
      Effect.flatMap((response) =>
        Effect.promise(() => response.text()).pipe(Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Json))))
      )
    )
  const continueAs = (account: string) => post({ path: "browser-accounts/continue", body: { account } })
  const session = () => send({ path: "get-session", init: { method: "GET" } })
  return { signIn, list, select, remaining, continueAs, session }
}

const requests = (auth: BetterAuthShape) => ({
  mine: (cookie: string) =>
    auth.handle(
      new Request(testOrigin + "/api/auth/account-recovery/activity", { headers: R.singleton("cookie", cookie) })
    ),
  activity: (input: { readonly target: string; readonly cookie: string }) =>
    auth.handle(
      new Request(testOrigin + "/api/auth/account-recovery/activity?target=" + encodeURIComponent(input.target), {
        headers: R.singleton("cookie", input.cookie)
      })
    ),
  review: (input: { readonly email: string; readonly cookie: string }) =>
    jsonText({ email: input.email }).pipe(
      Effect.flatMap((body) =>
        auth.handle(
          new Request(testOrigin + "/api/auth/account-recovery/review", {
            method: "POST",
            headers: { origin: testOrigin, cookie: input.cookie, "content-type": "application/json" },
            body
          })
        )
      )
    ),
  reset: (input: {
    readonly target: string
    readonly cookie: string
    readonly identityVerified: boolean
    readonly factorId: string
    readonly operationId: string
  }) =>
    jsonText({
      target: input.target,
      operationId: input.operationId,
      factorId: input.factorId,
      identityVerified: input.identityVerified
    }).pipe(
      Effect.flatMap((body) =>
        auth.handle(
          new Request(testOrigin + "/api/auth/account-recovery/reset", {
            method: "POST",
            headers: { origin: testOrigin, cookie: input.cookie, "content-type": "application/json" },
            body
          })
        )
      )
    )
})

type TrialBrowser = ReturnType<typeof trialBrowser>
type Requests = ReturnType<typeof requests>

/** Three accounts, each enrolled and trusted, with their sessions and the requests that read and reset them. */
interface Fixture extends Requests {
  readonly pool: Pool
  readonly shared: TrialBrowser
  readonly freshBrowser: () => TrialBrowser
  readonly operator: string
  readonly member: string
  readonly other: string
  readonly first: string
  readonly second: string
  readonly otherCookie: string
  readonly operatorCookie: string
}

const fixtureFor = Effect.fn("fixtureFor")(function* (
  operatorEmails: string
): Effect.fn.Return<
  Fixture,
  | Effect.Error<typeof temporaryPostgres>
  | PlatformError.PlatformError
  | S.SchemaError
  | Layer.Error<ReturnType<typeof trialSignIn>>
  | Effect.Error<ReturnType<BetterAuthShape["handle"]>>,
  D1Binding | FileSystem.FileSystem | Scope.Scope
> {
  const d1 = yield* D1Binding
  const pool = yield* temporaryPostgres
  yield* applyTrialMigrations(pool)
  const create = createAccountOn(pool)
  const operator = yield* create({ name: "Trial Operator", email: operatorEmail })
  const member = yield* create({ name: "Trial Member", email: memberEmail })
  const other = yield* create({ name: "Other Member", email: "other@example.test" })
  const layer = trialSignIn({
    pluginRoutes: false,
    connection: Effect.succeed(pool),
    d1,
    production: false,
    credential: Redacted.make("fixture-directory"),
    delivery: O.none(),
    challenge: O.none()
  })
  const context = yield* Layer.build(
    layer.pipe(
      Layer.provide(
        settingsLayer({
          ...testSettings,
          BETTER_AUTH_URL: testOrigin,
          AUTH_OPERATOR_EMAILS: operatorEmails
        })
      )
    )
  )
  const auth = Context.get(context, BetterAuth)
  const shared = trialBrowser(auth)
  const independent = trialBrowser(auth)
  const first = yield* shared.signIn(memberEmail)
  const second = yield* independent.signIn(memberEmail)
  const operatorCookie = yield* trialBrowser(auth).signIn(operatorEmail)
  const otherCookie = yield* shared.signIn("other@example.test")
  yield* Effect.promise(() =>
    pool.query('UPDATE "user" SET "emailVerified"=true, "twoFactorEnabled"=true WHERE id IN ($1,$2,$3)', [
      operator,
      member,
      other
    ])
  )
  yield* Effect.promise(() =>
    pool.query(`INSERT INTO "twoFactor"(id,secret,"backupCodes","userId") SELECT 'factor-'||id,id,id,id FROM "user"`)
  )
  yield* Effect.promise(() =>
    pool.query(
      `INSERT INTO verification (id,identifier,value,"expiresAt","createdAt","updatedAt")
     SELECT id,'trust-device-'||id,id,now()+interval '1 day',now(),now() FROM "user"`
    )
  )
  yield* Effect.promise(() =>
    pool.query(
      `INSERT INTO verification (id,identifier,value,"expiresAt","createdAt","updatedAt")
       SELECT prefix||u.id,prefix||u.id,CASE WHEN prefix='2fa-' THEN u.id ELSE '0' END,
         now()+interval '10 minutes',now(),now() FROM "user" u
         CROSS JOIN unnest(ARRAY['2fa-','2fa-attempts-2fa-','2fa-otp-2fa-']) AS prefixes(prefix)`
    )
  )
  return {
    pool,
    shared,
    freshBrowser: () => trialBrowser(auth),
    ...requests(auth),
    operator,
    member,
    other,
    first,
    second,
    otherCookie,
    operatorCookie
  }
})

const fixture = fixtureFor(operatorEmail)

const securityState = (input: { readonly pool: Pool; readonly target: string }) =>
  Effect.promise(() =>
    input.pool.query<{
      readonly enabled: boolean
      readonly factor: boolean
      readonly trust: boolean
      readonly sessions: boolean
      readonly challenges: number
    }>(
      `SELECT u."twoFactorEnabled" AS enabled,
         EXISTS(SELECT 1 FROM "twoFactor" t WHERE t."userId"=u.id) AS factor,
         EXISTS(SELECT 1 FROM verification v WHERE v.value=u.id AND v.identifier='trust-device-'||u.id) AS trust,
         EXISTS(SELECT 1 FROM session s WHERE s."userId"=u.id) AS sessions,
         (SELECT count(*)::int FROM verification WHERE identifier IN
           ('2fa-'||u.id,'2fa-attempts-2fa-'||u.id,'2fa-otp-2fa-'||u.id)) AS challenges
       FROM "user" u WHERE u.id=$1`,
      [input.target]
    )
  ).pipe(Effect.map((result) => result.rows))

const enrolled = { enabled: true, factor: true, trust: true, sessions: true, challenges: 3 }
const recovered = { enabled: false, factor: false, trust: false, sessions: false, challenges: 0 }

const activityEntries = S.decodeUnknownEffect(
  S.fromJsonString(
    S.Struct({
      canReview: S.Boolean,
      entries: S.Array(S.Struct({ actorId: S.String, actorName: S.String, createdAt: S.DateTimeUtcFromString }))
    })
  )
)

layer(Layer.merge(TestDatabase, NodeFileSystem.layer))("account-private authenticator recovery", (it) => {
  it.effect(
    "requires a different named operator to approve an operator’s recovery and names that reviewer in account activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof fixture> | Effect.Error<ReturnType<BetterAuthShape["handle"]>> | S.SchemaError,
      D1Binding | FileSystem.FileSystem | Scope.Scope
    > {
      const f = yield* fixtureFor(operatorEmail + "," + memberEmail)
      const target = f.operator
      const request = {
        target,
        factorId: "factor-" + target,
        operationId,
        cookie: f.operatorCookie,
        identityVerified: true
      }
      const selfLookup = yield* f.review({ email: operatorEmail, cookie: f.operatorCookie })
      expect(selfLookup.status).toBe(403)
      const self = yield* f.reset(request)
      expect(self.status).toBe(403)
      const unchanged = yield* securityState({ pool: f.pool, target })
      expect(unchanged).toEqual([enrolled])
      const own = yield* f.mine(f.operatorCookie)
      expect(own.status).toBe(200)
      const before = yield* Effect.promise(() => own.text()).pipe(Effect.flatMap(activityEntries))
      expect(before).toEqual({ canReview: true, entries: [] })

      const lookup = yield* f.review({ email: operatorEmail, cookie: f.first })
      expect(lookup.status).toBe(200)
      const selected = yield* Effect.promise(() => lookup.text()).pipe(
        Effect.flatMap(
          S.decodeUnknownEffect(
            S.fromJsonString(
              S.Struct({
                id: S.String,
                name: S.String,
                email: S.String,
                factorId: S.NonEmptyString
              })
            )
          )
        )
      )
      expect(selected).toEqual({ id: target, name: "Trial Operator", email: operatorEmail, factorId: request.factorId })
      const approved = yield* f.reset({ ...request, target: selected.id, factorId: selected.factorId, cookie: f.first })
      expect(approved.status).toBe(200)
      const ended = yield* f.mine(f.operatorCookie)
      expect(ended.status).toBe(401)
      const after = yield* securityState({ pool: f.pool, target })
      expect(after).toEqual([recovered])
      const reviewerState = yield* securityState({ pool: f.pool, target: f.member })
      expect(reviewerState).toEqual([enrolled])
      const read = yield* f.activity({ target, cookie: f.first })
      expect(read.status).toBe(200)
      const entries = yield* Effect.promise(() => read.text()).pipe(Effect.flatMap(activityEntries))
      expect(entries.entries).toHaveLength(1)
      expect(entries.entries[0]).toMatchObject({ actorId: f.member, actorName: "Trial Member" })
    }),
    60000
  )

  it.effect(
    "offers the account still signed in on a shared browser after the active member is reset, and opens it only when chosen",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof fixture> | Effect.Error<ReturnType<BetterAuthShape["handle"]>> | S.SchemaError,
      D1Binding | FileSystem.FileSystem | Scope.Scope
    > {
      const f = yield* fixture
      const target = f.member
      const chosen = yield* f.shared.select({ current: f.other, account: target })
      expect(chosen.status).toBe(200)
      const read1 = yield* f.shared.list()
      expect(read1).toMatchObject({ current: target })
      const read2 = yield* f.shared.remaining()
      expect(read2).toEqual({ accounts: [] })
      const whileActive = yield* f.shared.continueAs(f.other)
      expect(whileActive.status).toBe(409)
      const read3 = yield* f.shared.list()
      expect(read3).toMatchObject({ current: target })

      const reset = yield* f.reset({
        target,
        factorId: "factor-" + target,
        operationId,
        cookie: f.operatorCookie,
        identityVerified: true
      })
      expect(reset.status).toBe(200)

      const closed = yield* f.shared.session()
      const read4 = yield* Effect.promise(() => closed.text())
      expect(read4).toBe("null")
      const read5 = yield* f.shared.remaining()
      expect(read5).toEqual({
        accounts: [{ id: f.other, name: "Other Member", email: "other@example.test" }]
      })
      const stillClosed = yield* f.shared.session()
      const read6 = yield* Effect.promise(() => stillClosed.text())
      expect(read6).toBe("null")
      const recoveredChoice = yield* f.shared.continueAs(target)
      expect(recoveredChoice.status).toBe(409)

      const continued = yield* f.shared.continueAs(f.other)
      expect(continued.status).toBe(200)
      const read7 = yield* f.shared.list()
      expect(read7).toEqual({
        current: f.other,
        accounts: [{ id: f.other, name: "Other Member", email: "other@example.test" }]
      })
      const read8 = yield* f.shared.remaining()
      expect(read8).toEqual({ accounts: [] })
      const otherState = yield* securityState({ pool: f.pool, target: f.other })
      expect(otherState).toEqual([enrolled])
    })
  )

  it.effect(
    "requires a named operator and a checked identity, revokes only the recovered member, and records the reset once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof fixture> | Effect.Error<ReturnType<BetterAuthShape["handle"]>> | S.SchemaError,
      D1Binding | FileSystem.FileSystem | Scope.Scope
    > {
      const f = yield* fixture
      const target = f.member
      const request = {
        target,
        factorId: "factor-" + target,
        operationId,
        cookie: f.operatorCookie,
        identityVerified: true
      }
      const forbiddenLookup = yield* f.review({ email: memberEmail, cookie: f.otherCookie })
      expect(forbiddenLookup.status).toBe(403)
      const forbidden = yield* f.reset({ ...request, cookie: f.otherCookie })
      expect(forbidden.status).toBe(403)
      yield* Effect.promise(() => f.pool.query('UPDATE "user" SET "emailVerified"=false WHERE id=$1', [f.operator]))
      const unverified = yield* f.reset(request)
      expect(unverified.status).toBe(403)
      yield* Effect.promise(() => f.pool.query('UPDATE "user" SET "emailVerified"=true WHERE id=$1', [f.operator]))
      const unconfirmed = yield* f.reset({ ...request, identityVerified: false })
      expect(unconfirmed.status).toBe(400)
      for (const cookie of [f.first, f.second]) {
        const before = yield* f.activity({ target, cookie })
        expect(before.status).toBe(200)
      }
      const sharedBefore = yield* f.shared.list()
      expect(sharedBefore).toEqual({
        current: f.other,
        accounts: expect.arrayContaining([
          { id: target, name: "Trial Member", email: memberEmail },
          { id: f.other, name: "Other Member", email: "other@example.test" }
        ])
      })
      const reset = yield* f.reset(request)
      expect(reset.status).toBe(200)
      for (const cookie of [f.first, f.second]) {
        const after = yield* f.activity({ target, cookie })
        expect(after.status).toBe(401)
      }
      const sharedAfter = yield* f.shared.list()
      expect(sharedAfter).toEqual({
        current: f.other,
        accounts: [{ id: f.other, name: "Other Member", email: "other@example.test" }]
      })
      const staleChoice = yield* f.shared.select({ current: f.other, account: target })
      expect(staleChoice.status).toBe(409)
      const otherOwn = yield* f.activity({ target: f.other, cookie: f.otherCookie })
      expect(otherOwn.status).toBe(200)
      const privateEntry = yield* f.activity({ target, cookie: f.otherCookie })
      expect(privateEntry.status).toBe(403)

      const memberState = yield* securityState({ pool: f.pool, target })
      const otherState = yield* securityState({ pool: f.pool, target: f.other })
      expect(memberState).toEqual([recovered])
      expect(otherState).toEqual([enrolled])
      const newCookie = yield* f.freshBrowser().signIn(memberEmail)
      const own = yield* f.mine(newCookie)
      expect(own.status).toBe(200)
      const ownText = yield* Effect.promise(() => own.text())
      const entries = yield* activityEntries(ownText)
      expect(entries.entries).toHaveLength(1)
      expect(entries.entries[0]).toMatchObject({ actorId: f.operator, actorName: "Trial Operator" })
      const operatorRead = yield* f.activity({ target, cookie: f.operatorCookie })
      const operatorText = yield* Effect.promise(() => operatorRead.text())
      const operatorActivity = yield* activityEntries(operatorText)
      expect(operatorActivity.canReview).toBe(true)
      expect(entries.canReview).toBe(false)
      expect(operatorActivity.entries).toEqual(entries.entries)

      yield* Effect.promise(() => f.pool.query('UPDATE "user" SET "twoFactorEnabled"=true WHERE id=$1', [target]))
      yield* Effect.promise(() =>
        f.pool.query('INSERT INTO "twoFactor"(id,secret,"backupCodes","userId") VALUES ($1,$1,$1,$1)', [target])
      )
      const replay = yield* f.reset(request)
      expect(replay.status).toBe(200)
      const staleReview = yield* f.reset({ ...request, operationId: "0fe5f85c-8631-45b9-ae32-11e8788ce9f0" })
      expect(staleReview.status).toBe(409)
      const enrolledAgain = yield* Effect.promise(() =>
        f.pool.query('SELECT id FROM "twoFactor" WHERE "userId"=$1', [target])
      )
      expect(enrolledAgain.rows).toEqual([{ id: target }])
      const stillSignedIn = yield* f.activity({ target, cookie: newCookie })
      expect(stillSignedIn.status).toBe(200)
      const afterReplay = yield* Effect.promise(() => stillSignedIn.text())
      expect(afterReplay).toBe(ownText)
    }),
    60000
  )
})
