/**
 * For an admitted email sign-up, {@link dubLead} sends a {@link DubLead} with the click ID in `clickId`,
 * the new account ID in `customerExternalId` and `"Sign Up"` in `eventName`.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { DubLead, configuredDub, dubLead } from "@inventory/access-host/DubLead"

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
          database: memoryAdapter({
            user: [],
            session: [],
            account: [],
            verification: [],
            member: [],
            organization: []
          }),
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
            dubLead((lead) =>
              Effect.sync(() => {
                sent.push(lead)
              })
            )
          )
        })
      })
    )
  return { sent, auth }
}

const signUp = ({
  auth,
  clickId
}: {
  readonly auth: ReturnType<ReturnType<typeof recorded>["auth"]>
  readonly clickId: O.Option<string>
}) =>
  Effect.promise(() =>
    auth.handler(
      new Request(`${baseURL}/api/auth/sign-up/email`, {
        method: "POST",
        headers: {
          origin: baseURL,
          "content-type": "application/json",
          ...clickId.pipe(
            O.toArray,
            R.fromIterableWith((id) => ["cookie", `dub_id=${id}`])
          )
        },
        body: '{"name":"Ada Lovelace","email":"ada@example.test","password":"my-long-password"}'
      })
    )
  )

it("stays off without a token", () => {
  O.none<Redacted.Redacted<string>>().pipe(configuredDub, assertNone)
  const configured = Redacted.make("dub_test_token").pipe(
    O.some,
    configuredDub,
    O.map((declared) => declared.id)
  )
  assertSome(configured, "dub")
})

it.effect(
  "sends the click id and the user id only after an admitted email sign-up",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const open = recorded()
    const created = yield* signUp({ auth: open.auth(O.none()), clickId: O.some("clk_prairie") })
    expect(created.status).toBe(200)
    const answer = yield* Effect.promise(() => created.json())
    const user = yield* S.decodeUnknownEffect(SignedUp)(answer)
    // The lead carries these three fields and no others.
    const expected = yield* S.decodeEffect(DubLead)({
      clickId: "clk_prairie",
      customerExternalId: user.user.id,
      eventName: "Sign Up"
    })
    assertSome(A.head(open.sent), expected)

    const quiet = recorded()
    const withoutClick = yield* signUp({ auth: quiet.auth(O.none()), clickId: O.none() })
    expect(withoutClick.status).toBe(200)
    expect(quiet.sent).toEqual([])

    const closed = recorded()
    const refused = yield* signUp({ auth: closed.auth(O.some(() => false)), clickId: O.some("clk_prairie") })
    expect(refused.status).not.toBe(200)
    expect(closed.sent).toEqual([])
  })
)
