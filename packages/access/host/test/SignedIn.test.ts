/**
 * A Better Auth session read as the access context's signed-in user (goals/schema-and-unions, lane g): the same text,
 * through the context's own ids, and never written back.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"

import { SignedInUserFromAuthSession } from "../src/internal/signedIn.ts"
import { dana, danaAccount, danaSession, sevenDayExpiry } from "./support/dana.ts"

describe("a Better Auth session, read as the signed-in user", () => {
  it.effect(
    "names the same user, email and active organization, in the access context's ids",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* new TestSchema.Asserts(SignedInUserFromAuthSession).decoding().succeedEffect(
        danaSession(sevenDayExpiry),
        SignedInUser.make({
          userId: UserId.make(danaAccount.userId),
          email: Result.getOrThrow(S.decodeResult(AccountEmail)(danaAccount.email)),
          active: O.some(OrganizationId.make(dana.organizationId))
        })
      )
    })
  )
})
