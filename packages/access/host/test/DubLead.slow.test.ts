/**
 * An admitted email sign-up tells Dub its click id and the new account's id, and nothing else.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { configuredDub, dubLead, type DubLead } from "@inventory/access-host/DubLead"

import { $I } from "../src/internal/identity.ts"
import { choices, secret } from "./support/authOptions.ts"

class SignedUp extends S.Opaque<SignedUp, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({
      id: S.NonEmptyString.pipe(S.annotateKey({ description: "The new account's id" }))
    }).pipe(S.annotateKey({ description: "The account that was created" }))
  }).pipe($I.annotate("SignedUp", { description: "The account id a sign-up answer carries" }))
) {}

const baseURL = "https://inventory.example.test"

const recorded = () => {
  const sent: Array<DubLead> = []
  const auth = (mayCreateAccount: O.Option<(email: Redacted.Redacted<string>) => boolean>) =>
    betterAuth(
      composeAuth({
        rules: authOptions({
          ...choices,
          database: memoryAdapter({ user: [], session: [], account: [], verification: [], member: [], organization: [] }),
          secret,
          baseURL: O.some(baseURL),
          rateLimit: false,
          mayCreateAccount
        }),
        store: AuthStore.Enum.Postgres,
        declared: authPlugins({
          passkeySite: O.none(),
          challenge: O.none(),
          usernames: O.none(),
          signInCodes: O.none(),
          directory: O.none(),
          dub: O.some(
            dubLead((lead) => {
              sent.push(lead)
              return Promise.resolve()
            })
          )
        })
      })
    )
  return { sent, auth }
}

const signUp = (auth: ReturnType<ReturnType<typeof recorded>["auth"]>, clickId: O.Option<string>) =>
  auth.handler(
    new Request(`${baseURL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        origin: baseURL,
        "content-type": "application/json",
        ...O.match(clickId, { onNone: () => ({}), onSome: (id) => ({ cookie: `dub_id=${id}` }) })
      },
      body: '{"name":"Ada Lovelace","email":"ada@example.test","password":"my-long-password"}'
    })
  )

it("stays off without a token", () => {
  expect(configuredDub(O.none())).toEqual(O.none())
  expect(O.isSome(configuredDub(O.some(Redacted.make("dub_test_token"))))).toBe(true)
})

it.effect(
  "sends the click id and the user id only after an admitted email sign-up",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const open = recorded()
    const created = yield* Effect.promise(() => signUp(open.auth(O.none()), O.some("clk_prairie")))
    expect(created.status).toBe(200)
    const answer = yield* Effect.promise(() => created.json())
    const user = yield* S.decodeUnknownEffect(SignedUp)(answer)
    const lead = A.head(open.sent)
    expect(O.isSome(lead)).toBe(true)
    if (O.isNone(lead)) return
    expect(lead.value.clickId).toBe("clk_prairie")
    expect(lead.value.customerExternalId).toBe(user.user.id)
    expect(lead.value.eventName).toBe("Sign Up")
    expect(A.sort(R.keys(lead.value), Str.Order)).toEqual(["clickId", "customerExternalId", "eventName"])

    const quiet = recorded()
    const withoutClick = yield* Effect.promise(() => signUp(quiet.auth(O.none()), O.none()))
    expect(withoutClick.status).toBe(200)
    expect(quiet.sent).toEqual([])

    const closed = recorded()
    const refused = yield* Effect.promise(() => signUp(closed.auth(O.some(() => false)), O.some("clk_prairie")))
    expect(refused.status).not.toBe(200)
    expect(closed.sent).toEqual([])
  })
)
