/**
 * The verified copy against a real engine. A copy that lost a change, mixes two builds or is being filled again must
 * never read as verified, and nothing the feed does may reach a person's draft.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Command } from "@inventory/catalog-local/Draft"

import { comparisonCheckpoint } from "../src/internal/comparisonCheckpoint.ts"
import { comparisonCoverage } from "../src/internal/comparisonCoverage.ts"
import { comparisonReplica } from "../src/internal/comparisonReplica.ts"
import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { migrations } from "../src/internal/migrations.ts"
import { ShapeMessage } from "../src/internal/shapeMessage.ts"
import {
  headAt,
  itemMessage,
  markerMessage,
  mustRefetch,
  nextGeneration,
  removal,
  stored,
  upToDate
} from "./feedServer.ts"
import { runDraft, stageDraft } from "./savedDraft.ts"

const open = InventoryReplica.layer.pipe(
  Layer.provideMerge(Digest.layerWebCrypto),
  Layer.provideMerge(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void }))
)
const guard = Effect.void
const oak = "SHH-9574"
const pine = "SHH-9575"
const first = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z")
const later = DateTime.makeUnsafe("2026-01-02T00:00:00.000Z")

type Failure = DatabaseFailure | S.SchemaError

const apply = Effect.fnUntraced(function* (input: {
  readonly messages: ReadonlyArray<unknown>
  readonly offset?: string
  readonly handle?: string
  readonly guard?: Effect.Effect<void, DatabaseFailure>
}): Effect.fn.Return<boolean, Failure, InventoryReplica | Digest.Digest> {
  const replica = yield* InventoryReplica
  const messages = yield* ShapeMessage.decodeAnswer(input.messages)
  const given = { offset: "1_0", handle: "first", guard, ...input }
  const { handle, offset } = given
  return yield* replica.apply({ batch: { messages, offset, handle }, guard: given.guard })
})

const settle = Effect.fnUntraced(function* (
  input: Partial<ScopeHead.Encoded> & { readonly position: number; readonly at?: DateTime.Utc }
): Effect.fn.Return<string, Failure, InventoryReplica | Digest.Digest> {
  const replica = yield* InventoryReplica
  const { at, ...over } = { at: first, ...input }
  const head = yield* S.decodeEffect(ScopeHead)({ ...headAt(input.position), ...over })
  return yield* replica.settle({ head, at, guard })
})

/** What the review would read: the coverage's name, its time and each item's cost. */
const read = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly kind: string; readonly at: O.Option<DateTime.Utc>; readonly costs: ReadonlyArray<string> },
  Failure,
  InventoryReplica
> {
  const replica = yield* InventoryReplica
  const { coverage, items } = yield* replica.compare({ skus: [oak, pine], guard })
  const written = yield* Effect.forEach(items, (item) => ItemFields.encodeEffect(item), { concurrency: 1 })
  return {
    kind: coverage.kind,
    at: coverage.kind === "Never" ? O.none() : O.some(coverage.verifiedAt),
    costs: A.sort(
      A.map(written, ({ sku, unitCost }) => `${sku} ${unitCost}`),
      Order.String
    )
  }
})

const two = [stored([oak, "12.33"]), stored([pine, "8.5"])]

it.layer(open)("A lost change", (it) => {
  it.effect(
    "a dropped cost update with an equal count is found by the digest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Digest.Digest> {
      const marker = yield* markerMessage({ items: [stored([oak, "13.5"]), stored([pine, "8.5"])], position: 2 })
      yield* apply({ messages: [...A.map(two, (fields) => itemMessage({ fields })), marker, upToDate] })
      const broken = yield* settle({ position: 2 })
      expect(broken).toBe("Broken")
      const refused = yield* read()
      expect(refused).toEqual({ kind: "Never", at: O.none(), costs: [] })
      yield* apply({ messages: [itemMessage({ fields: stored([oak, "13.5"]) }), upToDate], offset: "2_0" })
      const verified = yield* settle({ position: 2 })
      expect(verified).toBe("Verified")
      const shown = yield* read()
      expect(shown).toEqual({ kind: "Verified", at: O.some(first), costs: [`${oak} 13.5`, `${pine} 8.5`] })
    })
  )
})

it.layer(open)("Every part of the marker", (it) => {
  it.effect(
    "reads verified only when generation, count, digest and the inventory's own log all agree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Digest.Digest> {
      const marker = yield* markerMessage({ items: two, position: 2 })
      const [oakRow, pineRow] = A.map(two, (fields) => itemMessage({ fields }))
      yield* apply({ messages: [oakRow, upToDate] })
      const unmarked = yield* settle({ position: 2 })
      expect(unmarked).toBe("Behind")
      yield* apply({ messages: [marker, upToDate] })
      const short = yield* settle({ position: 2 })
      expect(short).toBe("Broken")
      yield* apply({ messages: [itemMessage({ fields: stored([pine, "8.5"]), build: nextGeneration })] })
      const mixed = yield* settle({ position: 2 })
      expect(mixed).toBe("Broken")
      yield* apply({ messages: [pineRow] })
      const ahead = yield* settle({ position: 3 })
      expect(ahead).toBe("Behind")
      const replaced = yield* settle({ position: 2, source: Str.repeat("f", 32) })
      expect(replaced).toBe("Behind")
      const foreign = yield* settle({ position: 2, organizationId: "org_other" })
      expect(foreign).toBe("Broken")
      const before = yield* read()
      expect(before.kind).toBe("Never")
      const whole = yield* settle({ position: 2 })
      expect(whole).toBe("Verified")
      const again = yield* settle({ position: 2, at: later })
      expect(again).toBe("Verified")
      const shown = yield* read()
      expect(shown.at).toEqual(O.some(later))
      const moved = yield* settle({ position: 3, at: later })
      expect(moved).toBe("Behind")
      const behind = yield* read()
      expect(behind).toEqual({ ...shown, kind: "Behind" })
      yield* apply({ messages: [removal(pine), upToDate] })
      const gone = yield* settle({ position: 2, at: later })
      expect(gone).toBe("Broken")
    })
  )
})

it.layer(open)("A refetch", (it) => {
  it.effect(
    "replays old values without showing them, and keeps an unsent edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Database | Digest.Digest> {
      const draft = yield* stageDraft()
      const current = [stored([oak, "13.5"]), stored([pine, "8.5"])]
      const marker = yield* markerMessage({ items: current, position: 2 })
      yield* apply({ messages: [...A.map(current, (fields) => itemMessage({ fields })), marker, upToDate] })
      yield* settle({ position: 2 })
      const verified = yield* read()
      yield* apply({ messages: [mustRefetch], handle: "second", offset: "-1" })
      const replica = yield* InventoryReplica
      const start = yield* replica.resume(guard)
      assertNone(start)
      yield* apply({ messages: [itemMessage({ fields: stored([oak, "12.33"]) })], handle: "second", offset: "3_0" })
      const during = yield* read()
      expect(during).toEqual({ ...verified, kind: "Behind" })
      const newer = yield* markerMessage({ items: [stored([oak, "14.5"])], position: 3 })
      yield* apply({
        messages: [itemMessage({ fields: stored([oak, "14.5"]) }), newer, upToDate],
        handle: "second",
        offset: "4_0"
      })
      const settled = yield* settle({ position: 3, at: later })
      expect(settled).toBe("Verified")
      const after = yield* read()
      expect(after).toEqual({ kind: "Verified", at: O.some(later), costs: [`${oak} 14.5`] })
      yield* replica.discard(guard)
      const kept = yield* read()
      expect(kept).toEqual({ ...after, kind: "Behind" })
      const { draft: saved } = yield* runDraft(Command.cases.Read.make({}))
      expect(saved).toEqual(draft)
    })
  )
})

it.layer(open)("One answer", (it) => {
  it.effect(
    "stores its items and its place together, or neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Digest.Digest> {
      const replica = yield* InventoryReplica
      yield* apply({ messages: [itemMessage({ fields: stored([oak, "12.33"]) })] })
      const place = yield* replica.resume(guard)
      assertSome(place, { handle: "first", offset: "1_0" })
      const marker = yield* markerMessage({ items: [stored([oak, "12.33"])], position: 1 })
      // The permission is asked before the first statement, between the items and the place, and before the commit.
      for (const last of [0, 1, 2]) {
        const asked = yield* Ref.make(0)
        const lapsing = Ref.getAndUpdate(asked, Num.increment).pipe(
          Effect.flatMap((n) => (n < last ? Effect.void : Effect.fail(DatabaseFailure.make({ during: "Transaction" }))))
        )
        const failed = yield* apply({
          messages: [itemMessage({ fields: stored([oak, "99.00"]) })],
          offset: "2_0",
          guard: lapsing
        }).pipe(Effect.isFailure)
        expect(failed).toBe(true)
        const unmoved = yield* replica.resume(guard)
        expect(unmoved).toEqual(place)
      }
      yield* apply({ messages: [marker, upToDate], offset: "2_0" })
      const settled = yield* settle({ position: 1 })
      expect(settled).toBe("Verified")
    })
  )

  it.effect(
    "refuses another feed without a refetch, and a second organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Digest.Digest> {
      const other = yield* apply({ messages: [itemMessage({ fields: stored([pine, "1.00"]) })], handle: "other" })
      expect(other).toBe(false)
      const foreign = yield* apply({
        messages: [itemMessage({ fields: stored([pine, "1.00"]), owner: "org_other" })]
      })
      expect(foreign).toBe(false)
      const settled = yield* settle({ position: 1 })
      expect(settled).toBe("Verified")
    })
  )
})

/** Stores two items and their marker at position 2, and verifies them. */
const verifiedTwo = Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Digest.Digest> {
  const marker = yield* markerMessage({ items: two, position: 2 })
  yield* apply({ messages: [...A.map(two, (fields) => itemMessage({ fields })), marker, upToDate] })
  const settled = yield* settle({ position: 2 })
  expect(settled).toBe("Verified")
})
// What a release with another format would have left.
const unreadable = "{}"
const bothCosts = [`${oak} 12.33`, `${pine} 8.5`]

it.layer(open)("A stored place nobody can read", (it) => {
  it.effect(
    "is no place, and the rows it covered are not mixed with the new reading",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Database | Digest.Digest> {
      yield* verifiedTwo()
      const db = yield* Database
      yield* db.transaction((tx) => tx.update(comparisonCheckpoint).set({ marker: unreadable }))
      const replica = yield* InventoryReplica
      const place = yield* replica.resume(guard)
      assertNone(place)
      const marker = yield* markerMessage({ items: [stored([oak, "12.33"])], position: 3 })
      yield* apply({ messages: [itemMessage({ fields: stored([oak, "12.33"]) }), marker, upToDate] })
      const settled = yield* settle({ position: 3 })
      expect(settled).toBe("Verified")
      const shown = yield* read()
      expect(shown.costs).toEqual([`${oak} 12.33`])
    })
  )
})

it.layer(open)("A stored coverage nobody can read", (it) => {
  it.effect(
    "reads as never verified until the copy is checked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Database | Digest.Digest> {
      yield* verifiedTwo()
      const db = yield* Database
      yield* db.transaction((tx) => tx.update(comparisonCoverage).set({ marker: unreadable }))
      const unread = yield* read()
      expect(unread).toEqual({ kind: "Never", at: O.none(), costs: [] })
      const settled = yield* settle({ position: 2, at: later })
      expect(settled).toBe("Verified")
      const shown = yield* read()
      expect(shown).toEqual({ kind: "Verified", at: O.some(later), costs: bothCosts })
    })
  )
})

it.layer(open)("A stored item nobody can read", (it) => {
  it.effect(
    "makes the copy broken, so it is filled again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, InventoryReplica | Database | Digest.Digest> {
      yield* verifiedTwo()
      const behind = yield* settle({ position: 3 })
      expect(behind).toBe("Behind")
      const db = yield* Database
      yield* db.transaction((tx) => tx.update(comparisonReplica).set({ body: unreadable }))
      const settled = yield* settle({ position: 2 })
      expect(settled).toBe("Broken")
      const shown = yield* read()
      expect(shown).toEqual({ kind: "Behind", at: O.some(first), costs: bothCosts })
    })
  )
})
