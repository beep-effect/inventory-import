/**
 * Encoding the {@link Person} returned by {@link personOfMember} when an account's display data cannot be read.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { UserId } from "@inventory/kernel/Ids"

import { AuthModels, personOfMember } from "../src/internal/authRead.ts"

it.effect(
  "keeps the membership's target account through the wire when the account display lookup misses",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const userId = UserId.make("usr_dana")
    const member = yield* AuthModels.member.one({
      id: "mem_dana",
      organizationId: "org_prairie",
      userId,
      name: "Dana Whitfield",
      role: "admin"
    })
    const person = yield* personOfMember({ member, user: O.none() })
    const wire = yield* Person.encodeEffect(person)
    expect(wire).toMatchObject({ userId, name: "Dana Whitfield", email: null })
    const decoded = yield* Person.decodeEffect(wire)
    assertSome(decoded.userId, userId)
    assertNone(decoded.email)
  })
)
