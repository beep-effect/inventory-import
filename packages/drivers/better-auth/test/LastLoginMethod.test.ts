/**
 * The last sign-in method as the driver reads it from Better Auth's client: each method the app offers by its name,
 * and none for an empty cookie or a method the page does not offer.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { BrowserClient } from "@beep/better-auth/Client"
import { makeBetterAuthClient } from "@beep/better-auth/Client"
import { LoginMethod } from "@beep/better-auth/LastLoginMethod"

/** A client whose cookie holds `held`; every other call answers nothing, as none is made here. */
const holding = (held: string | null): BrowserClient => {
  const unused = () => Promise.resolve(null)
  return {
    emailOtp: { sendVerificationOtp: unused },
    signIn: { emailOtp: unused, email: unused },
    signUp: { email: unused },
    signOut: unused,
    organization: { create: unused, setActive: unused },
    getLastUsedLoginMethod: () => held
  }
}

const read = (held: string | null) => makeBetterAuthClient(Effect.succeed(holding(held))).lastLoginMethod

describe("the last sign-in method", () => {
  it.effect(
    "reads each method the app offers by its name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const method of LoginMethod.literals) {
        const marked = yield* read(method)
        expect(marked).toEqual(O.some(method))
      }
    })
  )

  it.effect(
    "reads none from an empty cookie, and from a method the page does not offer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const none = yield* read(null)
      const notOffered = yield* read("magic-link")
      const empty = yield* read("")
      expect([none, notOffered, empty]).toEqual([O.none(), O.none(), O.none()])
    })
  )
})
