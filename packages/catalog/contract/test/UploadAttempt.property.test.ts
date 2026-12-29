/**
 * A begin sent again must find the upload its key is bound to, and another file under the same key must be told
 * apart from it. The server compares the digests of the two starts, so equal starts must reach one digest, and a
 * start with any other file name, heading or count another.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"
import * as TestSchema from "effect/testing/TestSchema"

import { UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer, UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { uploadStartDigest } from "@inventory/catalog-contract/Staging/UploadStartDigest.rules"
import { UploadStartDigest } from "@inventory/catalog-contract/Staging/values/UploadStartDigest.value"

const schemas: R.ReadonlyRecord<string, S.Codec<unknown, unknown>> = {
  UploadStartDigest,
  UploadStanding,
  AttemptAnswer,
  UploadKeyReused
}

const written = {
  key: "3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3",
  head: {
    fileName: "items.csv",
    kind: "Csv",
    sheet: null,
    headerRowNumber: 1,
    columns: [
      { index: 0, letter: "A", label: "SKU" },
      { index: 1, letter: "B", label: "Quantity" }
    ],
    notes: []
  },
  rowCount: 40,
  chunkCount: 2
} as const

const digestOf = Effect.fnUntraced(function* (
  start: unknown
): Effect.fn.Return<UploadStartDigest, S.SchemaError, Digest.Digest> {
  const read = yield* S.decodeUnknownEffect(UploadStart)(start)
  return yield* uploadStartDigest(read)
})

/** The same start with one part of it changed. */
const changedParts: R.ReadonlyRecord<string, unknown> = {
  "upload key": { ...written, key: "9a1d6e52-7c38-4f0b-8e24-b5f3c60d17a9" },
  "file name": { ...written, head: { ...written.head, fileName: "items (1).csv" } },
  heading: {
    ...written,
    head: {
      ...written.head,
      columns: [written.head.columns[0], { index: 1, letter: "B", label: "Qty" }]
    }
  },
  "row count": { ...written, rowCount: 41 },
  "piece count": { ...written, chunkCount: 3 }
}

describe("what a begin is answered with", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.effect(
      `${name} is written and read back as itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* new TestSchema.Asserts(schema).verifyRoundTripEffect()
      })
    )
  }
})

it.layer(Digest.layerWebCrypto)("the digest of an upload's start", (it) => {
  it.effect.prop(
    "is the same for a start that was written, saved and read again",
    [Arbitrary.schema(UploadStart)],
    Effect.fnUntraced(function* ([start]): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const first = yield* uploadStartDigest(start)
      const saved = yield* UploadStart.encodeEffect(start)
      const again = yield* digestOf(saved)
      expect(again).toBe(first)
    }),
    { arbitrary: { runs: 100 } }
  )

  it.effect(
    "is the same in whatever order the start's fields were written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const { chunkCount, head, key, rowCount } = written
      const { columns, fileName, headerRowNumber, kind, notes, sheet } = head
      const first = yield* digestOf(written)
      const turned = yield* digestOf({
        chunkCount,
        rowCount,
        head: { notes, columns, headerRowNumber, sheet, kind, fileName },
        key
      })
      expect(turned).toBe(first)
    })
  )

  for (const [part, changed] of R.toEntries(changedParts)) {
    it.effect(
      `differs when the ${part} differs`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
        const first = yield* digestOf(written)
        const other = yield* digestOf(changed)
        expect(other).not.toBe(first)
      })
    )
  }

  it.effect(
    "stays the text already stored for a start, until its version changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const digest = yield* digestOf(written)
      expect(digest).toBe("v1:0f7c451c8d673ca3964f2b2a09fc70d19dbed1ca2dd53bd3f1f21808b50c0a3e")
    })
  )
})
