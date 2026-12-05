import { expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"
import { LockRefused } from "@inventory/client/Locks.browser"
import { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { Out } from "@inventory/client/Out.schema"
import { Owed } from "@inventory/client/Owed.schema"
import { Commit } from "@inventory/client/Receipt.schema"
import { SavedPress } from "@inventory/client/SavedPress.schema"
import { MemberKey } from "@inventory/kernel/Member"

it("generates valid entries for requests, receipts and saved presses", () => {
  new TestSchema.Asserts(Out).arbitrary().verifyGeneration()
  new TestSchema.Asserts(Owed).arbitrary().verifyGeneration()
  new TestSchema.Asserts(SavedPress).arbitrary().verifyGeneration()
})

// The member a press was sent under is kept as the text it always was: "" for nobody, "id/organizationId" for a member.
const savedPress = new TestSchema.Asserts(SavedPress)
const dana = MemberKey.make("mem_dana/org_prairie")

it.effect("reads a press saved for nobody from an empty member text", () =>
  savedPress.decoding().succeedEffect({ press: 1, member: "" }, SavedPress.make({ press: 1, member: O.none() }))
)

it.effect("reads a press saved for a member from the member's key", () =>
  savedPress
    .decoding()
    .succeedEffect({ press: 2, member: "mem_dana/org_prairie" }, SavedPress.make({ press: 2, member: O.some(dana) }))
)

it.effect("writes a press saved for nobody as an empty member text", () =>
  savedPress.encoding().succeedEffect(SavedPress.make({ press: 1, member: O.none() }), { press: 1, member: "" })
)

it.effect("writes a press saved for a member as the member's key", () =>
  savedPress
    .encoding()
    .succeedEffect(SavedPress.make({ press: 2, member: O.some(dana) }), { press: 2, member: "mem_dana/org_prairie" })
)

it("keeps request identities distinct at the same time", () => {
  const at = DateTime.makeUnsafe(0)
  const first = Out.make({ at })
  const second = Out.make({ at })
  expect(first).toEqual(second)
  expect(first).not.toBe(second)
})

it("preserves the values Effect hashes in both reactivity key forms and accepts the signed-out member key", () => {
  const receipt = Commit.make({ stream: "Counter/c-1", version: 4 })
  const at = DateTime.makeUnsafe(0)
  const key = Symbol("counter")
  const target = { id: "c-1" }
  const array = Owed.make({ id: 1, keys: [key, target], receipt, at })
  assertTrue(A.isArray<Owed["keys"]>(array.keys))
  expect(array.keys[0]).toBe(key)
  expect(array.keys[1]).toBe(target)
  const keyed = Owed.make({ id: 2, keys: { counters: [key, target] }, receipt, at })
  assertTrue(!A.isArray<Owed["keys"]>(keyed.keys))
  expect(keyed.keys.counters?.[0]).toBe(key)
  expect(keyed.keys.counters?.[1]).toBe(target)
  assertNone(SavedPress.make({ press: 1, member: O.none() }).member)
})

it("describes the browser errors and their keys", () => {
  expect(S.resolveAnnotations(LockRefused)).toMatchObject({ description: "A lock request the browser refused" })
  expect(S.resolveAnnotationsKey(LockRefused.fields.lock)).toMatchObject({
    description: "The name of the requested lock"
  })
  expect(S.resolveAnnotationsKey(LockRefused.fields.reason)).toMatchObject({
    description: "Why the browser refused the lock request"
  })
  expect(S.resolveAnnotations(ChunkNotLoaded)).toMatchObject({
    description: "A piece of the page's code that the browser could not load"
  })
  expect(S.resolveAnnotations(FileMoved)).toMatchObject({
    description: "A chosen file that the browser could no longer read"
  })
  expect(S.resolveAnnotations(NotSentElsewhere)).toMatchObject({
    description: "A write withheld after the page changed organization"
  })
  expect(S.resolveAnnotationsKey(NotSentElsewhere.fields.reason)).toMatchObject({
    description: "Why the write was not sent and where it can be tried again"
  })
})

it.effect(
  "encodes the browser errors with their original tags and fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const cause = "The browser refused"
    yield* new TestSchema.Asserts(LockRefused)
      .encoding()
      .succeedEffect(LockRefused.make({ lock: "inventory-tab", reason: cause }), {
        ...R.singleton<"_tag", "LockRefused">("_tag", "LockRefused"),
        lock: "inventory-tab",
        reason: cause
      })
    yield* new TestSchema.Asserts(ChunkNotLoaded).encoding().succeedEffect(ChunkNotLoaded.make({ cause }), {
      ...R.singleton<"_tag", "ChunkNotLoaded">("_tag", "ChunkNotLoaded"),
      cause
    })
    yield* new TestSchema.Asserts(FileMoved).encoding().succeedEffect(FileMoved.make({ cause }), {
      ...R.singleton<"_tag", "FileMoved">("_tag", "FileMoved"),
      cause
    })
    yield* new TestSchema.Asserts(NotSentElsewhere).encoding().succeedEffect(NotSentElsewhere.make({ reason: cause }), {
      ...R.singleton<"_tag", "NotSentElsewhere">("_tag", "NotSentElsewhere"),
      reason: cause
    })
  })
)
