/**
 * Tika's technical errors keep their reasons and encoded shapes, and each translates to the operation error its
 * reason names, with the sanitized cause only where extraction failed.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { FileProcessingOperationErrorReason } from "@beep/file-processing/Operation/Operation"
import { TIKA_ENGINE_NAME } from "@beep/tika/TikaConfig"
import { TikaError, TikaErrorOptions, TikaErrorReason, makeTikaError } from "@beep/tika/TikaError"
import {
  TIKA_ENGINE_UNAVAILABLE_MESSAGE,
  TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE,
  TikaOperationErrorWording,
  tikaOperationError
} from "@beep/tika/TikaErrorTranslation"

import { extractOperation } from "./fixtures.ts"

const noContext = TikaErrorOptions.make({})
const liveWording = TikaOperationErrorWording.make({})

const translationTable: ReadonlyArray<{
  readonly expected: FileProcessingOperationErrorReason
  readonly reason: TikaErrorReason
}> = [
  { expected: "EngineUnavailable", reason: "Config" },
  { expected: "EngineUnavailable", reason: "EngineUnavailable" },
  { expected: "EngineUnavailable", reason: "Transport" },
  { expected: "OperationTimedOut", reason: "Timeout" },
  { expected: "FileExtractionFailed", reason: "ResponseDecoding" },
  { expected: "FileExtractionFailed", reason: "ResponseStatus" },
  { expected: "OutputLimitExceeded", reason: "OutputBudget" }
]

describe("TikaErrorReason", () => {
  it.effect(
    "keeps the technical reason domain and encoded shapes stable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      deepStrictEqual(TikaErrorReason.literals, [
        "Config",
        "EngineUnavailable",
        "OutputBudget",
        "ResponseDecoding",
        "ResponseStatus",
        "Timeout",
        "Transport"
      ])
      const budgetError = makeTikaError("OutputBudget", noContext)
      const budget = yield* TikaError.encodeEffect(budgetError)
      // The tag is checked by decoding it back; the fields by their encoded values.
      const budgetDecoded = yield* TikaError.decodeUnknownEffect(budget)
      assertTrue(TikaError.equivalence(budgetDecoded, budgetError))
      deepStrictEqual(Struct.omit(budget, ["_tag"]), { reason: "OutputBudget" })
      const statusError = makeTikaError("ResponseStatus", TikaErrorOptions.make({ statusCode: S.Natural.make(415) }))
      const status = yield* TikaError.encodeEffect(statusError)
      const statusDecoded = yield* TikaError.decodeUnknownEffect(status)
      assertTrue(TikaError.equivalence(statusDecoded, statusError))
      deepStrictEqual(Struct.omit(status, ["_tag"]), { reason: "ResponseStatus", statusCode: 415 })
    })
  )

  it("treats field-equal TikaError instances as equivalent and field-different ones as distinct", () => {
    const a = TikaError.fromReason("Transport", noContext)
    const b = TikaError.fromReason("Transport", noContext)
    const c = TikaError.fromReason("Timeout", noContext)

    assertTrue(TikaError.equivalence(a, b))
    assertFalse(TikaError.equivalence(a, c))
  })
})

describe("tikaOperationError", () => {
  it("covers every technical reason in the translation table", () => {
    deepStrictEqual(
      A.sort(
        A.map(translationTable, (row) => row.reason),
        Order.String
      ),
      A.sort(TikaErrorReason.literals, Order.String)
    )
  })

  it.effect(
    "translates every technical reason to its operation reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const operation = yield* extractOperation({ format: "PlainText" })

      for (const { expected, reason } of translationTable) {
        const error = tikaOperationError(operation, { error: makeTikaError(reason, noContext), wording: liveWording })

        strictEqual(error.reason, expected)
        strictEqual(error.artifactId, operation.source.id)
        strictEqual(error.operationId, operation.operationId)
        strictEqual(error.engine, TIKA_ENGINE_NAME)
        strictEqual(error.format, operation.format)
      }
    })
  )

  it.effect(
    "translates a 415 response status to UnsupportedFileFormat",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const operation = yield* extractOperation({ format: "PlainText" })
      const unsupported = tikaOperationError(operation, {
        error: makeTikaError("ResponseStatus", TikaErrorOptions.make({ statusCode: S.Natural.make(415) })),
        wording: liveWording
      })
      const failed = tikaOperationError(operation, {
        error: makeTikaError("ResponseStatus", TikaErrorOptions.make({ statusCode: S.Natural.make(500) })),
        wording: liveWording
      })

      strictEqual(unsupported.reason, "UnsupportedFileFormat")
      strictEqual(failed.reason, "FileExtractionFailed")
    })
  )

  it.effect(
    "carries the sanitized cause only on the FileExtractionFailed arm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const operation = yield* extractOperation({ format: "PlainText" })
      const extractionFailed = tikaOperationError(operation, {
        error: makeTikaError("ResponseDecoding", TikaErrorOptions.make({ cause: "bad json" })),
        wording: liveWording
      })
      const budgetExceeded = tikaOperationError(operation, {
        error: makeTikaError("OutputBudget", TikaErrorOptions.make({ cause: "9 bytes" })),
        wording: liveWording
      })

      deepStrictEqual(extractionFailed.details, { cause: "bad json" })
      assertNone(O.fromUndefinedOr(budgetExceeded.details))
    })
  )

  it.effect(
    "lets the scaffold keep its own engine-unavailable wording",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const operation = yield* extractOperation({ format: "PlainText" })
      const error = makeTikaError("EngineUnavailable", noContext)
      const runtime = tikaOperationError(operation, { error, wording: liveWording })
      const scaffold = tikaOperationError(operation, {
        error,
        wording: TikaOperationErrorWording.make({ engineUnavailableMessage: TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE })
      })

      strictEqual(runtime.message, TIKA_ENGINE_UNAVAILABLE_MESSAGE)
      strictEqual(scaffold.message, TIKA_SCAFFOLD_ENGINE_UNAVAILABLE_MESSAGE)
    })
  )
})
