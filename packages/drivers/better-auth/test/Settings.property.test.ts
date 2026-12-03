/**
 * Which secret signs the sessions in each environment, including the exact signing threshold.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { BetterAuthConfigError } from "@beep/better-auth/BetterAuthError"
import { AuthSecret, resolveAuthSecret } from "@beep/better-auth/BetterAuthSession"

import { minimumSecretLength } from "../src/internal/signingSecret.ts"

// Validation can rebuild a Redacted wrapper. Compare the protected value without printing it.
const sameSecret = S.toEquivalence(AuthSecret.cases.Configured.fields.secret)

describe("the sign-in settings", () => {
  it.prop(
    "uses the exact configured secret when long enough and follows the environment policy otherwise",
    [Arbitrary.schema(BetterAuthSettings)],
    ([settings]) => {
      const chosen = resolveAuthSecret(settings)
      Result.match(chosen, {
        onSuccess: AuthSecret.match({
          Configured: ({ secret }) => {
            assertTrue(O.isSome(settings.secret), "A configured signing secret requires a secret in the settings")
            expect(sameSecret(settings.secret.value, secret)).toBe(true)
            expect(secret.pipe(Redacted.value, Str.length)).toBeGreaterThanOrEqual(minimumSecretLength)
          },
          Ephemeral: () => {
            expect(settings.production).toBe(false)
            expect(
              O.exists(settings.secret, (secret) => secret.pipe(Redacted.value, Str.length) >= minimumSecretLength)
            ).toBe(false)
          }
        }),
        onFailure: ({ problem }) => {
          expect(settings.production).toBe(true)
          O.match(settings.secret, {
            onNone: () => expect(problem).toBe("MissingSecret"),
            onSome: (secret) => {
              expect(problem).toBe("ShortSecret")
              expect(secret.pipe(Redacted.value, Str.length)).toBeLessThan(minimumSecretLength)
            }
          })
        }
      })
    },
    { arbitrary: { runs: 300 } }
  )

  it("rejects a missing production secret and allows an ephemeral development key", () => {
    const missing = resolveAuthSecret(BetterAuthSettings.make({ production: true }))
    assertFailure(missing, BetterAuthConfigError.make({ problem: "MissingSecret" }))
    expect(missing.failure.message).toContain(
      "BETTER_AUTH_SECRET is not set. Set it with `wrangler secret put BETTER_AUTH_SECRET`"
    )
    const chosen = resolveAuthSecret(BetterAuthSettings.make({ production: false }))
    assertSuccess(chosen, AuthSecret.cases.Ephemeral.make({}))
  })

  it("rejects a secret one character below the minimum in production with instructions and falls back in development", () => {
    const secret = Redacted.make(Str.repeat(minimumSecretLength - 1)("x"))
    const configured = O.some(secret)
    const production = resolveAuthSecret(BetterAuthSettings.make({ secret: configured, production: true }))
    assertFailure(production, BetterAuthConfigError.make({ problem: "ShortSecret" }))
    expect(production.failure.message).toContain(
      `BETTER_AUTH_SECRET is shorter than ${minimumSecretLength} characters.`
    )
    expect(production.failure.message).toContain("Set it with `wrangler secret put BETTER_AUTH_SECRET`")
    assertSuccess(
      resolveAuthSecret(BetterAuthSettings.make({ secret: configured, production: false })),
      AuthSecret.cases.Ephemeral.make({})
    )
  })

  it.each([minimumSecretLength, minimumSecretLength + 1])(
    "retains the configured %i-character secret in either environment",
    (length) => {
      const secret = Redacted.make(Str.repeat(length)("x"))
      const expected = AuthSecret.cases.Configured.make({ secret })
      for (const production of [true, false]) {
        const chosen = resolveAuthSecret(BetterAuthSettings.make({ secret: O.some(secret), production }))
        assertSuccess(chosen, expected)
        assertTrue(
          AuthSecret.guards.Configured(chosen.success),
          "A secret at or above the minimum should be configured"
        )
        expect(sameSecret(chosen.success.secret, secret)).toBe(true)
      }
    }
  )
})
