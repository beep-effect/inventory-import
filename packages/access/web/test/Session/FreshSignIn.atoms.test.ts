/**
 * Fresh sign-in preserves the waiting action and checks whose session the proof created.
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
import { freshSignIn, withFreshSignIn } from "@inventory/access-web/Session/FreshSignIn.atoms"
import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"

const fixture = vi.hoisted(() => ({
  active: "original",
  verifiedAs: "original",
  email: "person@example.test",
  accounts: ["original", "other"],
  requests: Array<string>(),
  codeChecks: 0
}))

vi.mock("../../src/Session/AuthAnswer.browser.ts", () => ({
  authAnswer: ({ path }: { readonly path: string }) =>
    Effect.suspend((): Effect.Effect<unknown, BetterAuthRefused> => {
      fixture.requests.push(path)
      if (Str.endsWith(path, "/list")) {
        return Str.isEmpty(fixture.active)
          ? Effect.fail(BetterAuthRefused.unanswered())
          : Effect.succeed({ current: fixture.active })
      }
      if (Str.endsWith(path, "/remaining")) {
        return Effect.succeed({
          accounts: Str.isEmpty(fixture.active) ? A.map(fixture.accounts, (id) => ({ id })) : []
        })
      }
      if (Str.endsWith(path, "/continue") || Str.endsWith(path, "/select")) fixture.active = "original"
      return Effect.succeed({ status: true })
    })
}))

vi.mock("../../src/Session/Session.atoms.ts", () => ({
  confirmingAccount: Atom.make(false),
  sessionView: Atom.make({ email: AccountEmail.decodeOption(fixture.email), actor: O.none(), features: O.none() }),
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
  fixture.codeChecks = 0
})

const { Message } = FreshSignInState

const waitFor = (check: () => void) => Effect.promise(() => vi.waitFor(check))

const outcome = Effect.fnUntraced(function* (
  verify: boolean
): Effect.fn.Return<() => Effect.Effect<never, FreshSignInNeeded>> {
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
  registry.set(freshSignIn, Message.cases.PasswordGiven.make({ password: Redacted.make("local-test-password") }))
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
    yield* waitFor(() => expect(FreshSignInState.State.guards.Challenge(registry.get(freshSignIn))).toBe(true))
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
    const action = yield* outcome(true)
    expect(action).toHaveBeenCalledTimes(2)
    expect(fixture.codeChecks).toBe(1)
  })
)

it.effect(
  "restores the original account and returns the first refusal when a challenge is cancelled",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const action = yield* outcome(false)
    expect(action).toHaveBeenCalledTimes(1)
    expect(fixture.requests).toContain("/api/auth/browser-accounts/continue")
    expect(fixture.codeChecks).toBe(0)
  })
)

it.effect(
  "leaves a switch in another tab alone and never replays the action",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    fixture.verifiedAs = "other"
    const action = yield* outcome(true)
    expect(action).toHaveBeenCalledTimes(1)
    expect(fixture.requests).not.toContain("/api/auth/browser-accounts/select")
    expect(fixture.requests).not.toContain("/api/auth/browser-accounts/continue")
  })
)
