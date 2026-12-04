/**
 * The contract's shared schemas of schema-and-unions step 5, order 4: a row id read into where its item is and
 * written back as the same text, the review's five outcomes, the Field registry that keeps every label and word, and
 * each command's refusals closed once, each keeping the HTTP status its endpoint answered with.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as TestSchema from "effect/testing/TestSchema"

import { EditRejection, ImportsApi, ItemNotFound, ItemsApi } from "@inventory/catalog-contract/Catalog.contract"
import {
  CommitRejection,
  ImportKept,
  RemoveRejection,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import {
  Field,
  FieldInfo,
  fieldInfo,
  fieldLabels,
  fieldWords,
  fields,
  requiredFields
} from "@inventory/catalog-contract/values/Field.value"
import { RowId, rowIdPattern } from "@inventory/catalog-contract/values/RowId.id"
import { RowPosition, RowPositionFromRowId } from "@inventory/catalog-contract/values/RowPosition.value"

import { $I } from "../src/internal/identity.ts"

describe("a row id read into where its item is", () => {
  it.effect(
    "reads a row of one item and an item of several, and writes each back as the same text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(RowPositionFromRowId)
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("row-56", RowPosition.make({ rowNumber: 56, part: O.none() }))
      yield* decoding.succeedEffect("row-8.2", RowPosition.make({ rowNumber: 8, part: O.some(2) }))
      yield* decoding.succeedEffect("row-9999999.9999", RowPosition.make({ rowNumber: 9_999_999, part: O.some(9999) }))
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect(RowPosition.make({ rowNumber: 56, part: O.none() }), "row-56")
      yield* encoding.succeedEffect(RowPosition.make({ rowNumber: 8, part: O.some(2) }), "row-8.2")
    })
  )

  it("refuses every text a row id's form refuses", () => {
    const texts = ["row-07", "row-0", "row-8.0", "row-8.", "row-1.5e2", "row-12345678", "row-8.10000", "row 8", "8"]
    A.forEach(texts, (text) => {
      assertFalse(rowIdPattern.test(text))
      assertNone(S.decodeUnknownOption(RowPositionFromRowId)(text))
    })
  })

  it.effect(
    "writes back each row id it reads as the same text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      new TestSchema.Asserts(RowPosition).arbitrary().verifyGeneration()
      for (const text of ["row-1", "row-56", "row-8.2", "row-9999999"]) {
        assertTrue(S.is(RowId)(text))
        const position = yield* S.decodeUnknownEffect(RowPositionFromRowId)(text)
        const written = yield* S.encodeEffect(RowPositionFromRowId)(position)
        expect(written).toBe(text)
      }
    })
  )
})

describe("the review's five outcomes", () => {
  it.effect(
    "are the five words a review's rows add up by",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ReviewOutcome)
      asserts.arbitrary().verifyGeneration()
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("Ready")
      yield* decoding.succeedEffect("Decision")
      yield* decoding.succeedEffect("Cannot")
      yield* decoding.succeedEffect("Out")
      yield* decoding.succeedEffect("Already")
      yield* decoding.failEffect("needs", `Expected ${$I.id("ReviewOutcome")}`)
      yield* asserts.encoding().succeedEffect("Already")
    })
  )
})

describe("the Field registry", () => {
  it("keeps every label, word and required field the screens and the reasons read", () => {
    expect(fieldLabels).toEqual({
      sku: "SKU",
      name: "Name",
      description: "Description",
      category: "Category",
      uom: "Unit of measure",
      unitCost: "Unit cost",
      quantityOnHand: "Quantity on hand",
      reorderPoint: "Reorder point",
      isActive: "Active",
      lotTracked: "Lot tracked",
      tags: "Tags",
      firstReceivedOn: "First received",
      discontinuedOn: "Discontinued on",
      dimensions: "Dimensions",
      vendors: "Vendors"
    })
    expect(fieldWords).toEqual({
      sku: "SKU",
      name: "name",
      description: "description",
      category: "category",
      uom: "unit of measure",
      unitCost: "unit cost",
      quantityOnHand: "quantity on hand",
      reorderPoint: "reorder point",
      isActive: "active",
      lotTracked: "lot tracked",
      tags: "tags",
      firstReceivedOn: "first received",
      discontinuedOn: "discontinued on",
      dimensions: "dimensions",
      vendors: "vendors"
    })
    expect(requiredFields).toEqual(["sku", "name", "category", "uom", "unitCost"])
    expect(R.keys(fieldLabels)).toEqual([...fields])
  })

  it("gives each field one entry a FieldInfo accepts", () => {
    assertTrue(A.every(fields, (field) => S.is(FieldInfo)(fieldInfo(field)) && S.is(Field)(field)))
    new TestSchema.Asserts(FieldInfo).arbitrary().verifyGeneration()
  })
})

describe("each command's refusals, closed once", () => {
  it("keep the statuses their endpoints answer with", () => {
    const statuses = (endpoint: HttpApiEndpoint.Top): ReadonlyArray<unknown> =>
      A.map(A.fromIterable(endpoint.error), (schema) => schema.ast.annotations?.["httpApiStatus"])
    expect(statuses(ImportsApi.endpoints.putChunk)).toEqual([403, 404])
    expect(statuses(ImportsApi.endpoints.finishUpload)).toEqual([403, 404])
    expect(statuses(ImportsApi.endpoints.match)).toEqual([403, 404, 409, 404, 409])
    expect(statuses(ImportsApi.endpoints.suggest)).toEqual([403, 404, 409])
    expect(statuses(ImportsApi.endpoints.decide)).toEqual([403, 404, 409, 400, 409])
    expect(statuses(ImportsApi.endpoints.commit)).toEqual([403, 404, 409, 409, 409, 400, 409])
    expect(statuses(ImportsApi.endpoints.takeBack)).toEqual([403, 404, 409, 409])
    expect(statuses(ImportsApi.endpoints.reopen)).toEqual([403, 404, 409])
    expect(statuses(ImportsApi.endpoints.remove)).toEqual([403, 404, 409, 409])
    expect(statuses(ItemsApi.endpoints.edit)).toEqual([403, 404, 409])
  })

  it("tell their members apart by the union's own match and guards", () => {
    const kept = ImportKept.make({ detail: ReviewFailure.cases.KeptOpen.make({ fileName: "items.csv" }) })
    expect(
      RemoveRejection.match(kept, {
        Forbidden: () => "forbidden",
        ImportNotFound: () => "not found",
        ImportKept: () => "kept",
        DraftMoved: () => "moved"
      })
    ).toBe("kept")
    assertFalse(CommitRejection.guards.DraftBusy(kept))
    const gone = ItemNotFound.make({ reason: "Gone." })
    assertTrue(EditRejection.isAnyOf(["ItemNotFound"])(gone))
    const notFound = UploadNotFound.make({ detail: ReviewFailure.cases.MissingUpload.make({}) })
    assertFalse(S.is(RemoveRejection)(notFound))
  })
})
