/**
 * Empty tables belong to the twin's schema; supplying one table preserves its rows and fills only the others.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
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

import { dana, samAccount } from "./support.ts"

const empty = { accounts: [], memberships: [], lines: [] }

describe("the access twin's initial state", () => {
  it.effect("constructs and decodes empty tables when a seed leaves them out", () =>
    Effect.gen(function* () {
      expect(AccessMemoryState.make({})).toEqual(empty)
      const decoded = yield* S.decodeEffect(AccessMemoryState)({})
      expect(decoded).toEqual(empty)
      expect(AccessSeedInput.make({})).toEqual(empty)
      const decodedSeed = yield* S.decodeEffect(AccessSeedInput)({})
      expect(decodedSeed).toEqual(empty)
    })
  )

  it.effect("preserves supplied accounts and memberships through constructor and decoding defaults", () =>
    Effect.gen(function* () {
      const emailKey = EmailToFind.make("sam@example.test")
      const account = MemoryAccount.make({ ...samAccount, emailKey })
      expect(AccessMemoryState.make({ accounts: [account] })).toEqual({ ...empty, accounts: [account] })
      const decoded = yield* S.decodeEffect(AccessMemoryState)({ memberships: [dana] })
      expect(decoded).toEqual({ ...empty, memberships: [dana] })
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

it.prop(
  "generates valid memory accounts with keys normalized from their own emails",
  [Arbitrary.schema(MemoryAccount)],
  ([row]) => {
    expect(S.is(MemoryAccount)(row)).toBe(true)
    assertSome(S.decodeOption(EmailToFind)(row.email), row.emailKey)
  }
)

const memoryAccount = new TestSchema.Asserts(MemoryAccount)
const unrelatedKey = { ...samAccount, emailKey: EmailToFind.make("another@example.test") }

it("cannot construct a memory account with an unrelated normalized key", () => {
  assertNone(MemoryAccount.makeOption(unrelatedKey))
})

it.effect("cannot decode a memory account with an unrelated normalized key", () =>
  memoryAccount.decoding().failEffect(unrelatedKey, "Expected an email key normalized from this account's email")
)

const seedInput = new TestSchema.Asserts(AccessSeedInput)

it.effect(
  "decodes the seed lookup key and encodes only the original account fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const seed = { accounts: [samAccount], memberships: [], lines: [] }
    const account = MemoryAccount.make({ ...samAccount, emailKey: EmailToFind.make("sam@example.test") })
    const decoded = AccessSeedInput.make({ accounts: [account] })
    yield* seedInput.decoding().succeedEffect(seed, decoded)
    yield* seedInput.encoding().succeedEffect(decoded, seed)
  })
)

layer(accessMemory({ accounts: [samAccount] }))("a mixed-case seed account", (it) => {
  it.effect(
    "preserves the display email and stores the independently specified lookup key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, AccessMemoryRef> {
      const ref = yield* AccessMemoryRef
      const state = yield* Ref.get(ref)
      const emailKey = EmailToFind.make("sam@example.test")
      const expected = MemoryAccount.make({ ...samAccount, emailKey })
      assertSome(A.head(state.accounts), expected)
      expect(state.accounts).toHaveLength(1)
      expect(state.memberships).toEqual([])
      expect(state.lines).toEqual([])
    })
  )
})
