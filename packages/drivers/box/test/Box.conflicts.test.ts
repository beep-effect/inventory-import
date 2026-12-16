/**
 * A Box conflict keeps only an item's id and kind and, for a file, its content hash and size: a malformed conflicts
 * value degrades without throwing, and no name or other field Box sent reaches the encoded error.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { BoxApiFailureConflict, BoxApiFailureContext, BoxError } from "@beep/box/BoxError"
import { throwInTest } from "@beep/test-throw"

import { fcRuns, mentionsAny, renderedForms } from "./support/boxFakes.ts"

const emptySha1 = "da39a3ee5e6b4b0d3255bfef95601890afd80709"
const itemName = "Engagement Letter - Jane Doe.pdf"
const etag = "etag-sentinel-7"
const sequenceId = "sequence-sentinel-3"
const ownerLogin = "owner-sentinel@example.invalid"

/** What box-node-sdk throws for a 409: the body Box answered, as its response info. */
const sdkFailure = (conflicts: unknown) => ({
  message: "409 Item with the same name already exists",
  name: "BoxApiError",
  responseInfo: {
    code: "item_name_in_use",
    contextInfo: { conflicts },
    helpUrl: "http://developers.box.com/docs/#errors",
    rawBody: "",
    requestId: "abcdef123456",
    statusCode: 409
  }
})

const folderConflicts = [{ etag, id: "11446498", name: itemName, sequence_id: sequenceId, type: "folder" }]

const fileConflict = {
  etag,
  file_version: { id: "5550001", sha1: emptySha1, type: "file_version" },
  id: "987654321",
  name: itemName,
  owned_by: { login: ownerLogin },
  sequence_id: sequenceId,
  sha1: emptySha1,
  size: 629644,
  type: "file"
}

const encodeContext = S.encodeEffect(BoxApiFailureContext)
const encodeConflict = S.encodeEffect(BoxApiFailureConflict)

/** The error's context as its encoded form, or none when the error has no context. */
const contextOf = Effect.fnUntraced(function* (
  error: BoxError
): Effect.fn.Return<O.Option<BoxApiFailureContext.Encoded>, S.SchemaError> {
  return yield* error.context.pipe(O.map(encodeContext), Effect.transposeOption)
})

describe("BoxError conflict detail", () => {
  it.effect(
    "keeps the id and type of a folder-create conflict list, with no hash or size",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const error = BoxError.fromUnknown({ method: "folders.createFolder", cause: sdkFailure(folderConflicts) })

      assertSome(error.status, 409)
      assertSome(error.code, "item_name_in_use")
      assertSome(error.requestId, "abcdef123456")
      const context = yield* contextOf(error)
      assertSome(context, { conflictCount: 1, conflicts: [{ id: "11446498", type: "folder" }] })
    })
  )

  it.effect(
    "reads a single file-upload conflict object as a list carrying the hash and size",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const error = BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure(fileConflict) })

      const context = yield* contextOf(error)
      assertSome(context, {
        conflictCount: 1,
        conflicts: [{ id: "987654321", sha1: emptySha1, size: 629644, type: "file" }]
      })
    })
  )

  it.effect(
    "keeps a file conflict whose hash or size is absent or unusable, dropping only that field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const error = BoxError.fromUnknown({
        method: "uploads.uploadFile",
        cause: sdkFailure([
          { id: "1", type: "file" },
          { id: "2", sha1: emptySha1, type: "file" },
          { id: "3", size: 12, type: "file" },
          { id: "4", sha1: "DA39A3EE5E6B4B0D3255BFEF95601890AFD80709", size: -1, type: "file" },
          { id: "5", sha1: 40, size: "12", type: "file" },
          { id: "6", sha1: itemName, size: 1.5, type: "web_link" }
        ])
      })

      const context = yield* contextOf(error)
      assertSome(context, {
        conflictCount: 6,
        conflicts: [
          { id: "1", type: "file" },
          { id: "2", sha1: emptySha1, type: "file" },
          { id: "3", size: 12, type: "file" },
          { id: "4", type: "file" },
          { id: "5", type: "file" },
          { id: "6", type: "web_link" }
        ]
      })
    })
  )

  it.effect(
    "gives no context for a conflicts value that is text, null, a number or a boolean",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const errors = A.map(["conflict", null, 409, true], (conflicts) =>
        BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure(conflicts) })
      )

      yield* Effect.forEach(
        errors,
        (error) =>
          Effect.sync(() => {
            assertNone(error.context)
            assertSome(error.status, 409)
          }),
        { concurrency: 1 }
      )
    })
  )

  it.effect(
    "counts junk list entries but keeps only the usable ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const error = BoxError.fromUnknown({
        method: "folders.createFolder",
        cause: sdkFailure([
          "junk",
          null,
          7,
          [],
          {},
          { id: "not-numeric", type: "folder" },
          { id: "12", type: "collaboration" },
          { id: 12, type: "folder" },
          { id: "13", type: "folder" }
        ])
      })

      const context = yield* contextOf(error)
      assertSome(context, { conflictCount: 9, conflicts: [{ id: "13", type: "folder" }] })
    })
  )

  it.effect(
    "counts an empty object as one unusable conflict and an empty list as none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const single = BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure({}) })
      const empty = BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure([]) })

      const singleContext = yield* contextOf(single)
      const emptyContext = yield* contextOf(empty)
      assertSome(singleContext, { conflictCount: 1, conflicts: [] })
      assertSome(emptyContext, { conflictCount: 0, conflicts: [] })
    })
  )

  it.effect(
    "survives a conflict whose property read throws",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const hostile = Object.defineProperty({ type: "file" }, "id", {
        enumerable: true,
        get: () => throwInTest(new TypeError("hostile getter"))
      })
      const error = BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure(hostile) })

      const context = yield* contextOf(error)
      assertSome(context, { conflictCount: 1, conflicts: [] })
    })
  )

  it.effect(
    "never carries the name or any unlisted conflict field into the encoded error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const sentinels = [
        itemName,
        etag,
        sequenceId,
        ownerLogin,
        "file_version",
        "5550001",
        "owned_by",
        "already exists"
      ]
      const errors = A.map([folderConflicts, fileConflict], (conflicts) =>
        BoxError.fromUnknown({ method: "uploads.uploadFile", cause: sdkFailure(conflicts) })
      )
      const texts = yield* renderedForms(errors)

      assertFalse(mentionsAny({ texts, sentinels }))
      assertTrue(A.some(texts, Str.includes(`"sha1":"${emptySha1}","size":629644`)))
    })
  )

  it.effect.prop(
    "round-trips any conflict and sheds an injected name on the way back out",
    [Arbitrary.schema(BoxApiFailureConflict)],
    Effect.fnUntraced(function* ([conflict]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encodeConflict(conflict)
      const decoded = yield* S.decodeEffect(BoxApiFailureConflict)(encoded)
      const shed = yield* S.decodeEffect(BoxApiFailureConflict)(Struct.assign(encoded, { etag, name: itemName }))
      const reencoded = yield* encodeConflict(shed)

      assertTrue(S.toEquivalence(BoxApiFailureConflict)(decoded, conflict))
      deepStrictEqual(reencoded, encoded)
    }),
    { arbitrary: fcRuns(25) }
  )

  it.effect(
    "encodes a conflict to exactly its approved keys and refuses an unsafe hash or size",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const withDetail = BoxApiFailureConflict.make({
        id: "987654321",
        sha1: O.some(emptySha1),
        size: O.some(0),
        type: "file"
      })

      const detailed = yield* encodeConflict(withDetail)
      const bare = yield* encodeConflict(BoxApiFailureConflict.make({ id: "1", type: "folder" }))
      const unsafeHash = yield* Effect.isFailure(
        S.decodeEffect(BoxApiFailureConflict)({ id: "1", sha1: itemName, type: "file" })
      )
      const unsafeSize = yield* Effect.isFailure(
        S.decodeEffect(BoxApiFailureConflict)({ id: "1", size: -1, type: "file" })
      )

      deepStrictEqual(detailed, { id: "987654321", sha1: emptySha1, size: 0, type: "file" })
      deepStrictEqual(bare, { id: "1", type: "folder" })
      assertTrue(unsafeHash)
      assertTrue(unsafeSize)
    })
  )
})
