import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { signUpEmail } from "better-auth/api"
import { expectTypeOf, vi } from "vitest"

import { SignUp, siteOperation } from "./support/signIn.ts"

it("generates valid sign-up fixtures with the declared wire type", () => {
  expectTypeOf<SignUp.Encoded>().toEqualTypeOf<typeof SignUp.Encoded>()
  new TestSchema.Asserts(SignUp).arbitrary().verifyGeneration()
})

it.prop("generates addresses accepted by the Better Auth sign-up route", [Arbitrary.schema(SignUp)], ([fixture]) => {
  const body = signUpEmail().options.body
  expect(body.safeParse({ name: "Dana", password: "a-password-long-enough", email: fixture.email }).success).toBe(true)
})

for (const email of ["dana.example.test", "dana@localhost"]) {
  it.effect(`refuses the sign-up address "${email}"`, () =>
    S.decodeEffect(SignUp)({ email, memberId: "mem_dana", organizationId: "org_prairie", role: "editor" }).pipe(
      Effect.result,
      Effect.map((result) => expect(result).toMatchObject(Result.fail(expect.any(S.SchemaError))))
    )
  )
}

it.effect("keeps the operation and original cause when the SDK rejects", () => {
  const cause = new Error("SDK rejected")
  const rejectedGetSession = vi.fn<Parameters<ReturnType<typeof siteOperation>>[0]>().mockRejectedValue(cause)
  return siteOperation("getSession")(rejectedGetSession).pipe(
    Effect.result,
    Effect.map((result) => {
      assertTrue(Result.isFailure(result))
      expect(result.failure).toHaveProperty("_tag", "SiteAuthError")
      expect(result.failure.operation).toBe("getSession")
      expect(result.failure.cause).toBe(cause)
    })
  )
})
