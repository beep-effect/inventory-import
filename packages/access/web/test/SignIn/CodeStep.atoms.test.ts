/**
 * Cross-step transitions after proof of an email address.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"

import { vi } from "vitest"

import { SignInOutcome } from "@beep/better-auth/ClientSchema"

import { codeStepOf } from "@inventory/access-web/SignIn/CodeStep.atoms"
import * as CodeStepState from "@inventory/access-web/SignIn/CodeStep.state"
import { signInCard } from "@inventory/access-web/SignIn/SignInCard.atoms"

import { makeRegistry } from "../Fixtures.ts"

const refresh = vi.hoisted(() => vi.fn())
vi.mock("../../src/Session/Session.atoms.ts", () => ({
  refreshSession: Atom.fnSync((_: void) => refresh())
}))
vi.mock("../../src/SignIn/SignInView.atoms.ts", () => ({ signInView: Atom.make("Password") }))
vi.mock("../../src/Access/Auth.browser.ts", () => ({
  auth: {
    requestVerification: () => Effect.void,
    requestEmailChange: () => Effect.void,
    requestCode: () => Effect.void,
    redeemCode: () => Effect.succeed(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
  }
}))

const messages = CodeStepState.Message.cases
const send = messages.Send.make({ address: Redacted.make("member@example.test") })
const code = Redacted.make("123456")

it.effect(
  "returns both address steps to the form when the destination needs correction",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const current = codeStepOf("CurrentAddress")
    const destination = codeStepOf("NewAddress")
    registry.mount(current)
    registry.mount(destination)
    registry.set(current, send)
    registry.set(current, messages.Submit.make({ code, second: O.some(Redacted.make("typo@example.test")) }))
    expect(registry.get(current)._tag).toBe("Done")
    expect(registry.get(destination)._tag).toBe("Entering")
    registry.set(destination, messages.Back.make({}))
    expect(registry.get(destination)._tag).toBe("Asking")
    expect(registry.get(current)._tag).toBe("Asking")
    registry.set(current, send)
    expect(registry.get(current)._tag).toBe("Entering")
  })
)

it.effect(
  "passes an emailed-code challenge to the card before refreshing the session",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    const step = codeStepOf("SignIn")
    registry.mount(step)
    registry.mount(signInCard)
    registry.set(step, send)
    registry.set(step, messages.Submit.make({ code, second: O.none() }))
    expect(registry.get(signInCard)).toMatchObject({ _tag: "Proving", methods: ["totp"] })
    expect(registry.get(step)._tag).toBe("Asking")
    expect(refresh).not.toHaveBeenCalled()
  })
)
