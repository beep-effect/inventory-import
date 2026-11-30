/**
 * Empty tables belong to the twin's schema; supplying one table preserves its rows and fills only the others.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import {
  AccessMemoryRef,
  AccessMemoryState,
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

for (const row of [MemoryAccount, MemoryMembership]) {
  it.prop("generates valid memory rows", [Arbitrary.schema(row)], ([value]) => {
    expect(S.is(row)(value)).toBe(true)
  })
}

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
