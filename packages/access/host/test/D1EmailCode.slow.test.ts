/**
 * Exercises the Worker's {@link signIn} layer against the migrated, seeded D1 database.
 * {@link SyntheticMailbox} exposes codes sent through {@link SignInCodeDelivery} after queued work finishes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { D1Binding } from "@beep/d1/D1"

import type { SyntheticMailboxShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeDelivery, SyntheticMailbox } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { signIn } from "@inventory/access-host/SignIn"

import { database, signInLayer, testConfig } from "./support/seededD1.ts"

const enabled = Layer.unwrap(
  Effect.gen(function* () {
    const delivery = yield* SignInCodeDelivery
    const mailbox = yield* SyntheticMailbox
    // The Worker hands delivery to waitUntil. Drain those tasks before inspecting the mailbox.
    const pending = A.empty<Effect.Effect<unknown>>()
    const recorded = Layer.sync(SyntheticMailbox, () => {
      const invitations: SyntheticMailboxShape["invitations"] = mailbox.invitations
      const received: SyntheticMailboxShape["received"] = Effect.suspend(() =>
        Effect.all(pending, { discard: true, concurrency: 1 })
      ).pipe(Effect.andThen(mailbox.received))
      return SyntheticMailbox.of({ received, invitations })
    })
    return signIn({
      database: yield* D1Binding,
      production: false,
      backgroundTasks: O.some((task) => {
        pending.push(Effect.promise(() => task))
      }),
      rateLimit: false,
      signInCodes: O.some(delivery),
      configureReference: identity
    }).pipe(Layer.merge(recorded))
  })
).pipe(Layer.provide(SignInCodeDelivery.synthetic), Layer.provideMerge(database), Layer.provide(testConfig))

const origin = "http://inventory.localhost"
const dana = "dana@example-works.test"
const marcus = "marcus@example-works.test"
const requestReset = "/email-otp/request-password-reset"
const sendCode = "/email-otp/send-verification-otp"
const redeem = "/sign-in/email-otp"
const encode = S.encodeEffect(S.fromJsonString(S.Record(S.String, S.String)))

const post = Effect.fnUntraced(function* ({
  path,
  body,
  fresh
}: {
  readonly path: string
  readonly body: Record<string, string>
  readonly fresh?: { readonly cookie: string; readonly account: string; readonly enroll?: boolean }
}): Effect.fn.Return<Response, BetterAuthError | S.SchemaError, BetterAuth> {
  const auth = yield* BetterAuth
  const headers = new Headers({ origin, "content-type": "application/json" })
  if (P.isNotUndefined(fresh)) {
    headers.set("cookie", fresh.cookie)
    headers.set("x-inventory-fresh-account", fresh.account)
    if (fresh.enroll === true) headers.set("x-inventory-authenticator", "enroll")
  }
  return yield* auth.handle(
    new Request(`${origin}/api/auth${path}`, { method: "POST", headers, body: yield* encode(body) })
  )
})

const latest = Effect.gen(function* () {
  const mailbox = yield* SyntheticMailbox
  const messages = yield* mailbox.received
  return yield* Effect.fromOption(A.last(messages)).pipe(Effect.orDie)
})

layer(signInLayer.pipe(Layer.provide(database), Layer.provide(testConfig)))("D1 without mail", (it) => {
  it.effect(
    "leaves emailed codes closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError, BetterAuth> {
      expect((yield* post({ path: requestReset, body: { email: dana } })).status).toBe(404)
      expect((yield* post({ path: sendCode, body: { email: dana, type: "sign-in" } })).status).toBe(404)
    })
  )
})

layer(enabled, { buildPerTest: true })("D1 with mail", (it) => {
  it.effect(
    "withholds mail and refuses previously issued proofs after verification is lost",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BetterAuthError | S.SchemaError,
      BetterAuth | SyntheticMailbox | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const mailbox = yield* SyntheticMailbox
      const ask = { path: requestReset, body: { email: dana } }
      const login = { path: sendCode, body: { email: dana, type: "sign-in" } }
      const sent = yield* post(ask)
      const reset = yield* latest
      expect((yield* post(login)).status).toBe(200)
      const proof = yield* latest
      yield* sql`UPDATE "user" SET emailVerified = 0 WHERE id = 'usr_dana'`.pipe(Effect.orDie)
      const refused = yield* post({ path: redeem, body: { email: dana, otp: Redacted.value(proof.code) } })
      expect(refused.status).toBe(400)
      expect(refused.headers.getSetCookie()).toHaveLength(0)
      const blocked = yield* post({
        path: "/email-otp/reset-password",
        body: { email: dana, otp: Redacted.value(reset.code), password: "another-long-password" }
      })
      expect(blocked.status).toBe(400)
      expect((yield* post(ask)).status).toBe(sent.status)
      expect((yield* post(login)).status).toBe(200)
      const messages = yield* mailbox.received
      expect(A.map(messages, (message) => message.purpose)).toEqual(["forget-password", "sign-in"])
      const original = yield* post({ path: "/sign-in/email", body: { email: dana, password: "local-test-password" } })
      expect(original.status).toBe(200)
    })
  )

  it.effect(
    "resets a verified password once and keeps an unknown address private",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BetterAuthError | S.SchemaError,
      BetterAuth | SyntheticMailbox
    > {
      const mailbox = yield* SyntheticMailbox
      const unknown = yield* post({ path: requestReset, body: { email: "absent@example.test" } })
      const withheld = yield* mailbox.received
      expect(withheld).toHaveLength(0)
      const sent = yield* post({ path: requestReset, body: { email: dana } })
      expect(sent.status).toBe(200)
      expect(unknown.status).toBe(sent.status)
      const absentReply = yield* Effect.promise(() => unknown.text())
      const knownReply = yield* Effect.promise(() => sent.text())
      expect(absentReply).toBe(knownReply)
      const message = yield* latest
      expect(message.purpose).toBe("forget-password")
      const password = "another-long-password"
      const reset = {
        path: "/email-otp/reset-password",
        body: { email: dana, otp: Redacted.value(message.code), password }
      }
      expect((yield* post(reset)).status).toBe(200)
      expect((yield* post(reset)).status).toBe(400)
      expect(
        (yield* post({ path: "/sign-in/email", body: { email: dana, password: "local-test-password" } })).status
      ).toBe(401)
      expect((yield* post({ path: "/sign-in/email", body: { email: dana, password } })).status).toBe(200)
    })
  )

  it.effect(
    "binds a fresh code request and proof to the original account before spending the code",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      BetterAuthError | S.SchemaError,
      BetterAuth | SyntheticMailbox
    > {
      const signed = yield* post({ path: "/sign-in/email", body: { email: dana, password: "local-test-password" } })
      const session = yield* Effect.fromOption(
        A.findFirst(signed.headers.getSetCookie(), Str.includes("inventory.session_token="))
      ).pipe(Effect.orDie)
      const fresh = { cookie: A.headNonEmpty(Str.split(session, ";")), account: "usr_dana" }
      const other = { path: sendCode, body: { email: marcus, type: "sign-in" } }
      expect((yield* post({ ...other, fresh })).status).toBe(409)
      // D1 has no enrollment hook. A caller cannot opt out of account binding by claiming enrollment.
      expect((yield* post({ ...other, fresh: { ...fresh, enroll: true } })).status).toBe(409)
      const mailbox = yield* SyntheticMailbox
      const withheld = yield* mailbox.received
      expect(withheld).toHaveLength(0)
      expect((yield* post(other)).status).toBe(200)
      const code = yield* latest
      expect(code.purpose).toBe("sign-in")
      const proof = { path: redeem, body: { email: marcus, otp: Redacted.value(code.code) } }
      const refused = yield* post({ ...proof, fresh })
      expect(refused.status).toBe(409)
      expect(refused.headers.getSetCookie()).toHaveLength(0)
      expect((yield* post(proof)).status).toBe(200)
      expect((yield* post({ path: sendCode, body: { email: dana, type: "sign-in" }, fresh })).status).toBe(200)
      const own = yield* latest
      expect((yield* post({ path: redeem, body: { email: dana, otp: Redacted.value(own.code) }, fresh })).status).toBe(
        200
      )
    })
  )
})
