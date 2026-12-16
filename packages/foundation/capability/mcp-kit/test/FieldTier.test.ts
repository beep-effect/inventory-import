/**
 * The field-tier projector and the columnar envelope.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  ColumnarEnvelope,
  FetchableHandle,
  FieldProjectionOutcome,
  defineFieldTiers,
  estimateJsonSize,
  projectFieldTier,
  projectWithinBudget,
  toColumnarEnvelope
} from "@beep/mcp-kit/FieldTier"

import { assertSchemaRoundTrip } from "./support/SchemaRoundTrip.ts"
import { fcRuns } from "./support/fcRuns.ts"

const documentTiers = defineFieldTiers({
  balanced: S.Struct({ abstractText: S.String, documentId: S.String, title: S.String }),
  complete: S.Struct({
    abstractText: S.String,
    documentBag: S.Array(S.String),
    documentId: S.String,
    title: S.String
  }),
  minimal: S.Struct({ documentId: S.String, title: S.String })
})

const documentBagFixture = A.makeBy(500, (index) => Str.repeat(20)(`document-page-content-${index}`))

const largeDocumentBagPayload: Record<string, unknown> = {
  abstractText: Str.repeat(2000)("A"),
  documentBag: documentBagFixture,
  documentId: "US-12345678-A1",
  title: "Fixture Patent Title"
}

const sortedKeys = (record: R.ReadonlyRecord<string, unknown>): ReadonlyArray<string> =>
  A.sort(R.keys(record), Order.String)

const mintFetchableHandle = (oversized: { readonly sizeBytes: number }): FetchableHandle =>
  FetchableHandle.make({
    handleId: "5b1d6a3e-8f3e-4a1a-9c1e-2e6b7a2f9c10",
    expiresAt: "2026-07-01T01:00:00.000Z",
    sizeBytes: S.Natural.make(oversized.sizeBytes),
    tier: "minimal"
  })

describe("field-tier projector", () => {
  it.each([
    { value: "ASCII", bytes: 7 },
    { value: "é😀", bytes: 8 },
    { value: "é", bytes: 5 },
    { value: "界", bytes: 5 },
    { value: "\ud800", bytes: 8 },
    { value: { value: "é😀" }, bytes: 18 }
  ])("measures compact JSON UTF-8 bytes: $bytes", ({ value, bytes }) => {
    assert.strictEqual(estimateJsonSize(value), bytes)
  })

  it("keeps a multibyte projection inline at its exact JSON budget", () => {
    const value = { documentId: "é", title: "😀" }
    const bytes = new TextEncoder().encode('{"documentId":"é","title":"😀"}').byteLength

    const atLimit = projectWithinBudget(value, { tiers: documentTiers, budgetBytes: bytes, mintFetchableHandle })
    const oneOver = projectWithinBudget(value, { tiers: documentTiers, budgetBytes: bytes - 1, mintFetchableHandle })

    assert.isTrue(FieldProjectionOutcome.guards.Inline(atLimit))
    FieldProjectionOutcome.match(oneOver, {
      Inline: () => assert.fail("expected a fetchable handle"),
      Fetchable: ({ handle }) => assert.strictEqual(handle.sizeBytes, bytes)
    })
  })

  it("reports an unencodable JSON value as infinite", () => {
    assert.strictEqual(estimateJsonSize(1n), Number.POSITIVE_INFINITY)
  })

  it("names minimal/balanced/complete as actual Schema.Struct variants", () => {
    assert.deepStrictEqual(sortedKeys(documentTiers.minimal.fields), ["documentId", "title"])
    assert.isTrue(S.isSchema(documentTiers.minimal))
    assert.isTrue(S.isSchema(documentTiers.balanced))
    assert.isTrue(S.isSchema(documentTiers.complete))
  })

  it("reduces a large documentBag-shaped fixture payload below a configured size budget", () => {
    const budgetBytes = S.Natural.make(500)
    const fullSize = estimateJsonSize(largeDocumentBagPayload)

    assert.isAbove(fullSize, budgetBytes)

    const projected = projectWithinBudget(largeDocumentBagPayload, {
      tiers: documentTiers,
      budgetBytes,
      mintFetchableHandle
    })

    FieldProjectionOutcome.match(projected, {
      Inline: (inline) => {
        assert.strictEqual(inline.tier, "minimal")
        assert.isAtMost(estimateJsonSize(inline.value), budgetBytes)
        assert.notProperty(inline.value, "documentBag")
        assert.deepStrictEqual(inline.value, {
          documentId: largeDocumentBagPayload["documentId"],
          title: largeDocumentBagPayload["title"]
        })
      },
      Fetchable: () => assert.fail("expected the minimal tier inline")
    })
  })

  it("projects a single named tier's field set", () => {
    const projected = projectFieldTier(largeDocumentBagPayload, "balanced", documentTiers)

    assert.deepStrictEqual(sortedKeys(projected), ["abstractText", "documentId", "title"])
    assert.deepStrictEqual(projected, {
      abstractText: largeDocumentBagPayload["abstractText"],
      documentId: largeDocumentBagPayload["documentId"],
      title: largeDocumentBagPayload["title"]
    })
  })

  it("never returns an oversized payload inline when even the minimal tier exceeds the budget", () => {
    const minimalProjectedSize = estimateJsonSize(projectFieldTier(largeDocumentBagPayload, "minimal", documentTiers))
    const impossibleBudgetBytes = S.Natural.make(1)

    assert.isAbove(minimalProjectedSize, impossibleBudgetBytes)

    const projected = projectWithinBudget(largeDocumentBagPayload, {
      tiers: documentTiers,
      budgetBytes: impossibleBudgetBytes,
      mintFetchableHandle
    })

    FieldProjectionOutcome.match(projected, {
      Inline: () => assert.fail("expected a fetchable handle"),
      Fetchable: (fetchable) => {
        assert.isTrue(FetchableHandle.is(fetchable.handle))
        assert.strictEqual(fetchable.handle.tier, "minimal")
      }
    })
    assert.notProperty(projected, "value")
  })

  it("rejects a negative or fractional budget before projecting", () => {
    assert.throws(() =>
      projectWithinBudget(largeDocumentBagPayload, { tiers: documentTiers, budgetBytes: -1, mintFetchableHandle })
    )
    assert.throws(() =>
      projectWithinBudget(largeDocumentBagPayload, { tiers: documentTiers, budgetBytes: 1.5, mintFetchableHandle })
    )
  })

  it.effect.prop(
    "round-trips FetchableHandle through its encoded shape",
    [Arbitrary.schema(FetchableHandle)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: FetchableHandle, value })
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "round-trips FieldProjectionOutcome through its encoded shape",
    [Arbitrary.schema(FieldProjectionOutcome)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: FieldProjectionOutcome, value })
    }),
    { arbitrary: fcRuns(50) }
  )
})

describe("toColumnarEnvelope", () => {
  it("unions column keys across all rows and never drops sparse fields", () => {
    const envelope = toColumnarEnvelope([{ title: "A" }, { id: "2", title: "B" }])

    assert.deepStrictEqual(envelope.columns, ["title", "id"])
    assert.deepStrictEqual(envelope.rows, [
      ["A", null],
      ["B", "2"]
    ])
    assert.deepStrictEqual(ColumnarEnvelope.fromRows([{ title: "A" }, { id: "2", title: "B" }]), envelope)
  })

  it.effect.prop(
    "round-trips the columnar envelope schema",
    [Arbitrary.schema(ColumnarEnvelope)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: ColumnarEnvelope, value })
    }),
    { arbitrary: fcRuns(50) }
  )
})
