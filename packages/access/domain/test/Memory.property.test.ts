/**
 * Empty tables come from {@link AccessMemoryState}; supplying one table preserves its rows and fills only the others.
 *
 * @packageDocumentation
 */

import { assert, describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import {
  AccessMemoryRef,
  AccessMemoryState,
  AccessSeedInput,
  MemoryAccount,
  MemoryMembership
} from "@inventory/access-domain/AccessState.memory"
import { Invariant } from "@inventory/kernel/Invariant"

import { dana, samAccount, seed } from "./support.ts"

const empty = { accounts: [], memberships: [], lines: [], memberRowsWritten: [] }

layer(AccessMemoryRef.seeded())("the access twin without a seed", (it) => {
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
    const invalidSeed = AccessMemoryRef.seeded({ accounts: [{ ...samAccount, email: marker }] })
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
      const decoded = yield* AccessMemoryState.decodeEffect({})
      expect(decoded).toEqual(empty)
      expect(AccessSeedInput.make({})).toEqual(empty)
      const decodedSeed = yield* AccessSeedInput.decodeEffect({})
      expect(decodedSeed).toEqual(empty)
    })
  )

  it.effect(
    "preserves supplied accounts and memberships through constructor and decoding defaults",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const emailKey = samAccount.email
      const account = MemoryAccount.make({ ...samAccount, emailKey })
      expect(AccessMemoryState.make({ accounts: [account] })).toEqual({ ...empty, accounts: [account] })
      const decoded = yield* AccessMemoryState.decodeEffect({ memberships: [dana] })
      expect(decoded).toEqual({ ...empty, memberships: [dana] })
      const accounts = yield* Effect.forEach(
        seed.accounts,
        (seedAccount) =>
          Effect.map(EmailToFind.decodeEffect(seedAccount.email), (key) =>
            MemoryAccount.make({ ...seedAccount, email: key, emailKey: key })
          ),
        { concurrency: 1 }
      )
      const made = AccessMemoryState.make({ ...seed, accounts })
      expect(made).toEqual({ ...empty, ...seed, accounts })
      const roundTripped = yield* AccessMemoryState.decodeEffect({
        accounts: A.map(made.accounts, (account) => Struct.assign(account, { email: Redacted.value(account.email) })),
        memberships: made.memberships
      })
      expect(roundTripped).toEqual(made)
    })
  )

  it.prop(
    "generates only valid states",
    [Arbitrary.schema(AccessMemoryState)],
    ([state]) => {
      expect(AccessMemoryState.is(state)).toBe(true)
    },
    { arbitrary: { runs: 50 } }
  )
})

it.prop("generates valid memory memberships", [Arbitrary.schema(MemoryMembership)], ([row]) => {
  expect(MemoryMembership.is(row)).toBe(true)
})

it.prop(
  "generates valid memory accounts with keys normalized from their own emails",
  [Arbitrary.schema(MemoryAccount)],
  ([row]) => {
    expect(MemoryAccount.is(row)).toBe(true)
    expect(Eq.equals(row.email, row.emailKey)).toBe(true)
  }
)

const memoryAccount = new TestSchema.Asserts(MemoryAccount)
const unrelatedKey = { ...samAccount, emailKey: Result.getOrThrow(EmailToFind.decodeResult("another@example.test")) }

it("cannot construct a memory account with an unrelated normalized key", () => {
  assertNone(MemoryAccount.makeOption(unrelatedKey))
})

it.effect("cannot decode a memory account with an unrelated normalized key", () =>
  memoryAccount
    .decoding()
    .failEffect(
      { ...unrelatedKey, email: "sam@example.test" },
      "Expected an email key normalized from this account's email"
    )
)

const seedInput = new TestSchema.Asserts(AccessSeedInput)

it.effect(
  "decodes the seed lookup key and encodes only the original account fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const seed = { accounts: [{ ...samAccount, email: "sam@example.test" }], memberships: [], lines: [] }
    const account = MemoryAccount.make({ ...samAccount, emailKey: samAccount.email })
    const decoded = AccessSeedInput.make({ accounts: [account] })
    yield* seedInput.decoding().succeedEffect(seed, decoded)
    yield* seedInput.encoding().succeedEffect(decoded, { ...seed, memberRowsWritten: [] })
  })
)

layer(AccessMemoryRef.seeded({ accounts: [{ ...samAccount, email: "Sam@Example.test" }] }))(
  "a mixed-case seed account",
  (it) => {
    it.effect(
      "preserves the display email and stores the independently specified lookup key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AccessMemoryRef> {
        const ref = yield* AccessMemoryRef
        const state = yield* Ref.get(ref)
        const emailKey = samAccount.email
        const expected = MemoryAccount.make({ ...samAccount, emailKey })
        assertSome(A.head(state.accounts), expected)
        expect(state.accounts).toHaveLength(1)
        expect(state.memberships).toEqual([])
        expect(state.lines).toEqual([])
      })
    )
  }
)
