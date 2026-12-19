/**
 * {@link withFreshSignIn} preserves the waiting action while the {@link freshSignIn} prompt collects proof.
 * The tests check whose session that proof created.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { beforeEach, vi } from "vitest"

import { BetterAuthRefused, FreshSignInNeeded, SignInOutcome } from "@beep/better-auth/ClientSchema"

import { NoOrganization } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { freshEmail, freshSignIn, withFreshSignIn } from "@inventory/access-web/Session/FreshSignIn.atoms"
import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"

import { FreshSignInProblem } from "../../src/Session/FreshSignIn.catalog.ts"

const fixture = vi.hoisted(() => ({
  active: "original",
  verifiedAs: "original",
  email: "person@example.test",
  accounts: ["original", "other"],
  requests: Array<string>(),
  rateLimited: false,
  codeChecks: 0
}))

vi.mock("@inventory/client/Http.browser", () => ({
  request: () => (path: string) =>
    Effect.suspend((): Effect.Effect<Response, BetterAuthRefused> => {
      fixture.requests.push(path)
      if (Str.endsWith(path, "/list")) {
        return Str.isEmpty(fixture.active)
          ? Effect.fail(BetterAuthRefused.unanswered())
          : Effect.succeed(Response.json({ current: fixture.active }))
      }
      if (Str.endsWith(path, "/remaining")) {
        return Effect.succeed(
          Response.json({
            accounts: Str.isEmpty(fixture.active) ? A.map(fixture.accounts, (id) => ({ id })) : []
          })
        )
      }
      if (Str.endsWith(path, "/continue") || Str.endsWith(path, "/select")) fixture.active = "original"
      return Effect.succeed(Response.json({ status: true }))
    })
}))

vi.mock("../../src/Session/Session.atoms.ts", () => ({
  confirmingAccount: Atom.make(false),
  sessionView: Atom.make({
    email: AccountEmail.decodeOption(fixture.email),
    actor: O.none(),
    features: O.some(
      SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false, emailCode: O.some(true) })
    )
  }),
  refreshSession: Atom.fnSync((_: void) => {})
}))

vi.mock("../../src/Session/Session.runtime.ts", () => ({
  askSession: () =>
    Effect.suspend(() =>
      O.match(AccountEmail.decodeOption(fixture.active === "other" ? "other@example.test" : fixture.email), {
        onNone: () => Effect.fail("Test account has an invalid email"),
        onSome: (email) =>
          Effect.succeed(
            NoOrganization.make({
              email,
              organizations: [],
              features: SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
            })
          )
      })
    )
}))

vi.mock("../../src/Access/Auth.browser.ts", () => ({
  auth: {
    requestCode: (email: Redacted.Redacted<string>) =>
      Effect.sync(() => {
        expect(Redacted.value(email)).toBe(fixture.email)
        fixture.requests.push("send")
      }).pipe(
        Effect.andThen(() =>
          fixture.rateLimited
            ? Effect.fail(BetterAuthRefused.make({ status: O.some(429), sentence: O.none(), retryAfter: O.some(30) }))
            : Effect.void
        )
      ),
    redeemCode: ({ email }: { readonly email: Redacted.Redacted<string> }) =>
      Effect.sync(() => {
        expect(Redacted.value(email)).toBe(fixture.email)
        fixture.requests.push("redeem")
        fixture.active = ""
        return SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] })
      }),
    signIn: () =>
      Effect.sync(() => {
        fixture.active = ""
        return SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] })
      }),
    verifySecondFactor: () =>
      Effect.sync(() => {
        fixture.active = fixture.verifiedAs
        fixture.codeChecks += 1
      })
  }
}))

beforeEach(() => {
  fixture.active = "original"
  fixture.verifiedAs = "original"
  fixture.requests = []
  fixture.rateLimited = false
  fixture.codeChecks = 0
})

const { Message } = FreshSignInState

const waitFor = (check: () => void) => Effect.promise(() => vi.waitFor(check))

const outcome = Effect.fnUntraced(function* ({
  verify,
  emailCode
}: {
  readonly verify: boolean
  readonly emailCode: boolean
}): Effect.fn.Return<() => Effect.Effect<never, FreshSignInNeeded>> {
  const registry = AtomRegistry.make()
  const refusal = FreshSignInNeeded.make({})
  const action = vi.fn(() => Effect.fail(refusal))
  const first = yield* Effect.suspend(action).pipe(
    withFreshSignIn,
    Effect.flip,
    Effect.provideService(AtomRegistry.AtomRegistry, registry),
    Effect.forkChild
  )
  yield* waitFor(() => expect(FreshSignInState.State.guards.Asking(registry.get(freshSignIn))).toBe(true))
  if (emailCode) {
    registry.set(freshSignIn, Message.cases.EmailRequested.make({}))
    yield* waitFor(() => expect(registry.get(freshSignIn)).toMatchObject({ way: "EmailCode" }))
    expect(action).toHaveBeenCalledTimes(1)
    registry.set(freshSignIn, Message.cases.EmailCodeGiven.make({ code: Redacted.make("654321") }))
  } else registry.set(freshSignIn, Message.cases.PasswordGiven.make({ password: Redacted.make("local-test-password") }))
  yield* waitFor(() => expect(FreshSignInState.State.guards.Challenge(registry.get(freshSignIn))).toBe(true))
  expect(action).toHaveBeenCalledTimes(1)
  expect(fixture.active).toBe("")
  const another = FreshSignInNeeded.make({})
  const concurrent = yield* Effect.fail(another).pipe(
    withFreshSignIn,
    Effect.flip,
    Effect.provideService(AtomRegistry.AtomRegistry, registry)
  )
  expect(concurrent).toBe(another)
  expect(FreshSignInState.State.guards.Challenge(registry.get(freshSignIn))).toBe(true)
  if (verify) registry.set(freshSignIn, Message.cases.CodeGiven.make({ code: Redacted.make("123456") }))
  else registry.set(freshSignIn, Message.cases.Closed.make({}))
  if (verify && fixture.verifiedAs === "other") {
    yield* waitFor(() => expect(FreshSignInState.State.guards.Recovery(registry.get(freshSignIn))).toBe(true))
    registry.set(freshSignIn, Message.cases.Closed.make({}))
  }
  const result = yield* Fiber.join(first)
  registry.dispose()
  expect(result).toBe(refusal)
  expect(fixture.active).toBe(fixture.verifiedAs)
  expect(fixture.accounts).toEqual(["original", "other"])
  return action
})

it.effect(
  "retries a freshness refusal exactly once after an authenticator proof",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const action = yield* outcome({ verify: true, emailCode: false })
    expect(action).toHaveBeenCalledTimes(2)
    expect(fixture.codeChecks).toBe(1)
  })
)

it.effect(
  "restores the original account and returns the first refusal when a challenge is cancelled",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const action = yield* outcome({ verify: false, emailCode: false })
    expect(action).toHaveBeenCalledTimes(1)
    expect(fixture.requests).toContain("/api/auth/browser-accounts/continue")
    expect(fixture.codeChecks).toBe(0)
  })
)

it.effect(
  "leaves a switch in another tab alone and never replays the action",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    fixture.verifiedAs = "other"
    const action = yield* outcome({ verify: true, emailCode: false })
    expect(action).toHaveBeenCalledTimes(1)
    expect(fixture.requests).not.toContain("/api/auth/browser-accounts/select")
    expect(fixture.requests).not.toContain("/api/auth/browser-accounts/continue")
  })
)

it.effect(
  "keeps the original address through email sign-in and waits for the second factor before retrying",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const action = yield* outcome({ verify: true, emailCode: true })
    expect(action).toHaveBeenCalledTimes(2)
    expect(fixture.codeChecks).toBe(1)
    expect(fixture.requests).toContain("send")
    expect(fixture.requests).toContain("redeem")
    expect(fixture.requests).toContain("/api/auth/browser-accounts/remember")
  })
)

it.effect(
  "honours the server's resend delay until the dialog closes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    fixture.rateLimited = true
    const registry = AtomRegistry.make()
    const refusal = FreshSignInNeeded.make({})
    const result = yield* Effect.fail(refusal).pipe(
      withFreshSignIn,
      Effect.flip,
      Effect.provideService(AtomRegistry.AtomRegistry, registry),
      Effect.forkChild
    )
    yield* waitFor(() => expect(FreshSignInState.State.guards.Asking(registry.get(freshSignIn))).toBe(true))
    const request = Message.cases.EmailRequested.make({})
    registry.set(freshSignIn, request)
    yield* waitFor(() => expect(registry.get(freshEmail).seconds).toBe(30))
    registry.set(freshSignIn, request)
    expect(registry.get(freshSignIn)).toMatchObject({ problem: O.some(FreshSignInProblem.cases.WaitToTry.make({})) })
    expect(A.filter(fixture.requests, (path) => path === "send")).toHaveLength(1)
    registry.set(freshSignIn, Message.cases.Closed.make({}))
    const returned = yield* Fiber.join(result)
    expect(returned).toBe(refusal)
    expect(registry.get(freshEmail)).toEqual({ address: O.none(), seconds: 0 })
    registry.dispose()
  })
)
