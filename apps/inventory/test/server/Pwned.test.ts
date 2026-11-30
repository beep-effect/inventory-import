import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { vi } from "vitest"

import { authOptions } from "@inventory/access-host/AuthOptions"

// The breach check (Have I Been Pwned) is a setting, PWNED_PASSWORD_CHECK. Off, sign-up never calls the service. On
// and unreachable, sign-up is refused: the check fails closed, as the README says. The real service is asked in
// test/server/Pwned.live.test.ts. Better Auth runs here with this app's options on its in-memory adapter: the check
// sits in its password hashing, before anything is stored, so the database does not change what is tested.

/** A password that has been in breaches many times: what the check exists to refuse. */
const breached = "password1234"

/** Better Auth with this app's options, the breach check as given, on a fresh in-memory store. */
const authWith = (pwnedPasswordCheck: boolean) =>
  betterAuth(
    authOptions({
      baseURL: O.none(),
      secureCookies: false,
      mayCreateAccount: O.none(),
      passwordToVerify: O.none(),
      backgroundTasks: O.none(),
      database: memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        organization: [],
        member: [],
        invitation: [],
        rateLimit: []
      }),
      secret: Str.repeat(32)("x"),
      pwnedPasswordCheck,
      rateLimit: false
    })
  )

const toJson = S.encodeEffect(S.fromJsonString(S.Unknown))

/** A sign-up as the app's own page sends it. */
const signUp: {
  (email: string): (auth: ReturnType<typeof authWith>) => Effect.Effect<Response>
  (auth: ReturnType<typeof authWith>, email: string): Effect.Effect<Response>
} = dual(
  2,
  Effect.fnUntraced(function* (auth: ReturnType<typeof authWith>, email: string): Effect.fn.Return<Response, never> {
    const body = yield* toJson({ name: "Someone", email, password: breached }).pipe(Effect.orDie)
    return yield* Effect.promise(() =>
      auth.handler(
        new Request("http://localhost/api/auth/sign-up/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost", "sec-fetch-site": "same-origin" },
          body
        })
      )
    )
  })
)

/**
 * Every request sent out while `effect` runs, answered by `answer`: the breach service is the only one sign-up asks,
 * and nothing else is reached. The requests are read from the stand-in's own record of its calls.
 */
/** What the stand-in answers each request with. */
type Answer = () => Promise<Response>

/** The effect's result, and the URL of every request it sent. */
type Watched<A> = { readonly result: A; readonly calls: ReadonlyArray<string> }

const watchingPwned: {
  (answer: Answer): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<Watched<A>, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, answer: Answer): Effect.Effect<Watched<A>, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, answer: Answer): Effect.Effect<Watched<A>, E, R> =>
  Effect.acquireUseRelease(
    Effect.sync(() => vi.spyOn(globalThis, "fetch").mockImplementation(answer)),
    (spy) =>
      Effect.map(effect, (result) => ({
        result,
        calls: A.map(spy.mock.calls, ([input]) => (input instanceof Request ? input.url : String(input)))
      })),
    (spy) => Effect.sync(() => spy.mockRestore())
  )
)

it.effect(
  "off: a breached password is let through and the service is never called",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { result, calls } = yield* watchingPwned(signUp(authWith(false), "off@example.test"), () =>
      Promise.reject(new Error("the breach service must not be called"))
    )
    expect(result.status).toBe(200)
    expect(calls).toEqual([])
  })
)

it.effect(
  "on and unreachable: sign-up is refused, and only a hash prefix was sent",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { result, calls } = yield* watchingPwned(signUp(authWith(true), "offline@example.test"), () =>
      Promise.reject(new TypeError("fetch failed"))
    )
    expect(result.status).toBe(500)
    const answer = yield* Effect.promise(() => result.json())
    expect(answer).toMatchObject({
      message: "Failed to check password. Please try again later."
    })
    // Only the first five characters of the SHA-1 hash go out: never the password.
    expect(A.map(calls, Str.replace(/[0-9A-F]{5}$/, "XXXXX"))).toEqual(["https://api.pwnedpasswords.com/range/XXXXX"])
  })
)
