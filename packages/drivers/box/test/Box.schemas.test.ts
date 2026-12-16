/**
 * The Box driver's schemas: a generated enum reads values newer than the SDK's list, a generated record decodes
 * through its suspended fields, and every handwritten schema round-trips without its encoded shape drifting.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { BoxCcgConfig } from "@beep/box/BoxConfig"
import { BoxError, BoxErrorDiagnostic } from "@beep/box/BoxError"
import { Collection, EventEventTypeField } from "@beep/box/BoxModels"
import { BoxGetZipDownloadContentPayload, BoxPartAccumulator, BoxUploadBigFilePayload } from "@beep/box/BoxStreaming"

import { roundTripProperty, roundTrips } from "./support/boxFakes.ts"

describe("Box generated schemas", () => {
  it.effect(
    "accepts future Box enum values generated as open unions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const eventType = yield* S.decodeEffect(EventEventTypeField)("FUTURE_BOX_EVENT")

      strictEqual(eventType, "FUTURE_BOX_EVENT")
    })
  )

  it.effect(
    "decodes generated collection fields through their suspended schemas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const collection = yield* S.decodeEffect(Collection)({
        id: "collection-id",
        type: "collection",
        name: "Favorites",
        collectionType: "favorites"
      })

      deepStrictEqual(
        [collection.id, collection.type, collection.name, collection.collectionType],
        ["collection-id", "collection", "Favorites", "favorites"]
      )
    })
  )
})

describe("Box handwritten schemas", () => {
  roundTripProperty({
    name: "round-trips BoxCcgConfig without encoded-shape drift",
    schema: BoxCcgConfig,
    arbitrary: Arbitrary.schema(BoxCcgConfig)
  })

  roundTripProperty({
    name: "round-trips BoxErrorDiagnostic without encoded-shape drift",
    schema: BoxErrorDiagnostic,
    arbitrary: Arbitrary.schema(BoxErrorDiagnostic)
  })

  roundTripProperty({
    name: "round-trips BoxError, and so every option it is made from, without encoded-shape drift",
    schema: BoxError,
    arbitrary: Arbitrary.schema(BoxError)
  })

  roundTripProperty({
    name: "round-trips BoxPartAccumulator without encoded-shape drift",
    schema: BoxPartAccumulator,
    arbitrary: Arbitrary.schema(BoxPartAccumulator)
  })

  roundTripProperty({
    name: "round-trips BoxUploadBigFilePayload without encoded-shape drift",
    schema: BoxUploadBigFilePayload,
    arbitrary: Arbitrary.schema(S.Natural).pipe(
      Arbitrary.map((fileSize) =>
        BoxUploadBigFilePayload.make({
          file: new Uint8Array([1, 2, 3]),
          fileName: "large-document.txt",
          fileSize,
          parentFolderId: "0"
        })
      )
    )
  })

  it.effect(
    "round-trips handwritten schema values without encoded-shape drift, and refuses a plain-HTTP zip URL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decodeZip = S.decodeEffect(BoxGetZipDownloadContentPayload)
      const payload = yield* decodeZip({ downloadUrl: "https://example.com/content" })
      yield* roundTrips({ schema: BoxGetZipDownloadContentPayload, value: payload })
      const plainHttp = yield* Effect.isFailure(decodeZip({ downloadUrl: "http://example.com/content" }))

      assertTrue(plainHttp)
    })
  )
})
