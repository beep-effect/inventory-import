/**
 * An offline review trusts its copy of the inventory only when the copy's digest equals the inventory's. So the
 * digest must miss no changed field, and must not tell apart two copies that hold the same items. The changes that
 * keep a copy current must say which change came before them. Items are generated from their schema. The oracle for
 * a changed field is the item's own written form.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as TestSchema from "effect/testing/TestSchema"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { ComparisonDigest } from "@inventory/catalog-contract/Comparison/values/ComparisonDigest.value"
import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ComparisonRecord } from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { Coverage, CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead, SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { OrganizationId } from "@inventory/kernel/Ids"

const runs = { arbitrary: { runs: 100 } }
const organizationId = OrganizationId.make("org_prairie")

const digestOf = (items: ReadonlyArray<ItemFields>) => comparisonDigest({ organizationId, items })

const stored = (changed: Partial<ItemFields.Encoded>): ItemFields.Encoded => ({
  sku: "SHH-9574",
  name: "Oak Foam Insert",
  description: "Oak foam insert for general use.",
  category: "Packaging",
  uom: "EA",
  unitCost: "12.33",
  quantityOnHand: 3845,
  reorderPoint: 402,
  stocking: { kind: "Active" },
  lotTracked: false,
  tags: ["fragile", "oak"],
  firstReceivedOn: "2019-03-18",
  dimensions: null,
  vendors: [],
  ...changed
})

const digestOfStored = Effect.fnUntraced(function* (
  changed: Partial<ItemFields.Encoded>
): Effect.fn.Return<ComparisonDigest, S.SchemaError, Digest.Digest> {
  const item = yield* ItemFields.decodeEffect(stored(changed))
  return yield* digestOf([item])
})

const schemas: R.ReadonlyRecord<string, S.Codec<unknown, unknown>> = {
  ComparisonSourceId,
  ComparisonGenerationId,
  LogPosition,
  ComparisonRecord,
  ComparisonChange,
  ComparisonDigest,
  ScopeHead,
  SourceCut,
  CoverageMarker,
  Coverage
}

describe("what a copy of the inventory is made of", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.effect(
      `${name} is written and read back as itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* new TestSchema.Asserts(schema).verifyRoundTripEffect()
      })
    )
  }

  it.effect(
    "refuses a change that does not stand after the one before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const removal = (position: number) => ({
        kind: "Delete",
        organizationId,
        position,
        previousPosition: 7,
        sku: "SHH-9574"
      })
      const reads = (position: number) => Effect.isSuccess(S.decodeUnknownEffect(ComparisonChange)(removal(position)))
      const later = yield* reads(8)
      const same = yield* reads(7)
      const earlier = yield* reads(6)
      expect([later, same, earlier]).toEqual([true, false, false])
    })
  )

  it.effect(
    "refuses an item written in a form it does not know",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const reads = (format: number) =>
        Effect.isSuccess(
          S.decodeUnknownEffect(ComparisonRecord)({ organizationId, position: 1, format, fields: stored({}) })
        )
      const known = yield* reads(1)
      const later = yield* reads(2)
      expect([known, later]).toEqual([true, false])
    })
  )
})

it.layer(Digest.layerWebCrypto)("the digest of an organization's items", (it) => {
  it.effect.prop(
    "is the same in any order",
    [Arbitrary.schema(S.Array(ItemFields).check(S.isMaxLength(6)))],
    Effect.fnUntraced(function* ([items]): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const forwards = yield* digestOf(items)
      const backwards = yield* digestOf(A.reverse(items))
      const rotated = yield* digestOf(A.rotate(items, 1))
      expect([backwards, rotated]).toEqual([forwards, forwards])
    }),
    runs
  )

  it.effect.prop(
    "changes when any one field changes",
    [Arbitrary.schema(ItemFields), Arbitrary.schema(ItemFields)],
    Effect.fnUntraced(function* ([item, other]): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const before = yield* digestOf([item])
      const written = yield* ItemFields.encodeEffect(item)
      const otherWritten = yield* ItemFields.encodeEffect(other)
      for (const field of Struct.keys(ItemFields.fields)) {
        const changed = yield* ItemFields.decodeEffect({ ...written, [field]: otherWritten[field] })
        const after = yield* digestOf([changed])
        expect({ field, same: after === before }).toEqual({
          field,
          same: Eq.equals(written[field], otherWritten[field])
        })
      }
    }),
    runs
  )

  it.effect(
    "notices one missed cost although the number of items is right",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const old = yield* digestOfStored({ unitCost: "12.33" })
      const current = yield* digestOfStored({ unitCost: "13.45" })
      expect(old).not.toBe(current)
    })
  )

  it.effect(
    "keeps a cost's third decimal, and reads 12.5 and 12.50 as one cost",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const item = yield* ItemFields.decodeEffect(stored({ unitCost: "1.005" }))
      const written = yield* ItemFields.encodeEffect(item)
      expect(written.unitCost).toBe("1.005")
      const exact = yield* digestOf([item])
      const down = yield* digestOfStored({ unitCost: "1" })
      const up = yield* digestOfStored({ unitCost: "1.01" })
      expect(A.contains([down, up], exact)).toBe(false)
      const short = yield* digestOfStored({ unitCost: "12.5" })
      const padded = yield* digestOfStored({ unitCost: "12.50" })
      expect(padded).toBe(short)
    })
  )

  it.effect(
    "is one digest for a row stored with untidy tags and for the copy made from it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const old = yield* ItemFields.decodeEffect(stored({ tags: [" Fragile", "oak", "", "OAK "] }))
      const inInventory = yield* digestOf([old])
      const sent = yield* ItemFields.encodeEffect(old)
      const copied = yield* ItemFields.decodeEffect(sent)
      const inBrowser = yield* digestOf([copied])
      const tidy = yield* digestOfStored({})
      expect([inInventory, inBrowser]).toEqual([tidy, tidy])
    })
  )

  it.effect(
    "is worked out for a text that is not whole Unicode, and still notices when it changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const high = yield* digestOfStored({ description: "\ud800" })
      const low = yield* digestOfStored({ description: "\udc00" })
      expect(high).not.toBe(low)
    })
  )

  it.effect(
    "tells an empty organization from another, and both from one with an item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const empty = yield* digestOf([])
      const again = yield* digestOf([])
      const elsewhere = yield* comparisonDigest({ organizationId: OrganizationId.make("org_harbor"), items: [] })
      const filled = yield* digestOfStored({})
      expect(again).toBe(empty)
      expect(A.dedupe([empty, elsewhere, filled])).toHaveLength(3)
    })
  )

  it.effect(
    "is this exact text for this item, so a changed way of working it out needs a new version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const digest = yield* digestOfStored({})
      expect(digest).toBe("v1:efb28a0a87dbd9df926e01eca75dceed4cc61bbede3db9d06b1e115286c25ca7")
    })
  )
})
