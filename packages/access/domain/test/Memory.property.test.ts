/**
 * Empty tables belong to the twin's schema; supplying one table preserves its rows and fills only the others.
 *
 * @packageDocumentation
 */

import { assert, describe, expect, it, layer } from "@effect/vitest"
import { assertEquals, assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import {
  AccessMemoryRef,
  AccessMemoryState,
  AccessSeedInput,
  MemoryAccount,
  MemoryMembership,
  accessMemory
} from "@inventory/access-domain/Access.memory"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { dana, samAccount, seed } from "./support.ts"

/** Sam's account as the twin holds it: the email the seed wrote with capitals, lower-cased. */
const sam = MemoryAccount.make({ userId: samAccount.userId, name: samAccount.name, email: samAccount.email })

const empty = { accounts: [], memberships: [], lines: [] }

layer(accessMemory())("the access twin without a seed", (it) => {
  it.effect(
    "builds with empty tables",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AccessMemoryRef> {
      const ref = yield* AccessMemoryRef
      const state = yield* Ref.get(ref)
      expect(state).toEqual(empty)
    })
  )
})

it.effect(
  "dies with a sanitized invariant defect when the seed email is invalid",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const marker = "private-seed-email-marker"
    const invalidSeed = accessMemory({ accounts: [{ ...samAccount.row, email: marker }] })
    const outcome = yield* Layer.build(invalidSeed).pipe(Effect.scoped, Effect.exit)
    assert(Exit.isFailure(outcome))
    expect(Cause.findDefect(outcome.cause)).toEqual(
      Result.succeed(Invariant.make({ message: "Invalid access memory seed" }))
    )
    expect(Cause.pretty(outcome.cause)).not.toContain(marker)
  })
)

describe("the access twin's initial state", () => {
  it.effect(
    "constructs and decodes empty tables when a seed leaves them out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      expect(AccessMemoryState.make({})).toEqual(empty)
      const decoded = yield* S.decodeEffect(AccessMemoryState)({})
      expect(decoded).toEqual(empty)
      expect(AccessSeedInput.make({})).toEqual(empty)
      const decodedSeed = yield* S.decodeEffect(AccessSeedInput)({})
      expect(decodedSeed).toEqual(empty)
    })
  )

  it.effect(
    "preserves supplied accounts and memberships through constructor and decoding defaults",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      assertEquals(AccessMemoryState.make({ accounts: [sam] }), AccessMemoryState.make({ ...empty, accounts: [sam] }))
      const decoded = yield* S.decodeEffect(AccessMemoryState)({ memberships: [dana] })
      expect(decoded).toEqual({ ...empty, memberships: [dana] })
      const accounts = yield* Effect.forEach(seed.accounts, (row) => S.decodeEffect(MemoryAccount)(row), {
        concurrency: 1
      })
      const made = AccessMemoryState.make({ ...seed, accounts })
      const roundTripped = yield* S.encodeEffect(AccessMemoryState)(made).pipe(
        Effect.flatMap(S.decodeEffect(AccessMemoryState))
      )
      assertEquals(roundTripped, made)
    })
  )

  it.prop(
    "generates only valid states",
    [Arbitrary.schema(AccessMemoryState)],
    ([state]) => {
      expect(S.is(AccessMemoryState)(state)).toBe(true)
    },
    { arbitrary: { runs: 50 } }
  )
})

it.prop("generates valid memory memberships", [Arbitrary.schema(MemoryMembership)], ([row]) => {
  expect(S.is(MemoryMembership)(row)).toBe(true)
})

it.prop("generates valid memory accounts", [Arbitrary.schema(MemoryAccount)], ([row]) => {
  expect(S.is(MemoryAccount)(row)).toBe(true)
})

const seedInput = new TestSchema.Asserts(AccessSeedInput)

it.effect(
  "reads a seed account's email by the kit's rule, and writes it back lower-cased",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* S.decodeEffect(AccessSeedInput)({ accounts: [samAccount.row] })
    assertEquals(decoded, AccessSeedInput.make({ accounts: [sam] }))
    yield* seedInput.encoding().succeedEffect(decoded, {
      accounts: [{ ...samAccount.row, email: "sam@example.test" }],
      memberships: [],
      lines: []
    })
  })
)

layer(accessMemory({ accounts: [samAccount.row] }))("a mixed-case seed account", (it) => {
  it.effect(
    "is held with its email lower-cased",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AccessMemoryRef> {
      const ref = yield* AccessMemoryRef
      const state = yield* Ref.get(ref)
      assertEquals(state.accounts, [sam])
      expect(state.memberships).toEqual([])
      expect(state.lines).toEqual([])
    })
  )

  it.effect(
    "is found by its email typed in any case, with spaces, and no other email finds it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, PeopleStore> {
      const people = yield* PeopleStore
      const typed = yield* S.decodeEffect(EmailToFind)(" sam@EXAMPLE.test ")
      const found = yield* people.accountByEmail(typed)
      assertSome(found, Account.make({ userId: samAccount.userId, name: samAccount.name }))
      const other = yield* S.decodeEffect(EmailToFind)("sam@example.com")
      const missing = yield* people.accountByEmail(other)
      assertNone(missing)
    })
  )
})
