import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
import { PageOcrError, PageOcrErrorReason } from "@beep/file-processing/PageOcr/PageOcr"
import {
  PageImage,
  PageOcrEngineIdentity,
  PageOcrModelIdentity,
  PageOcrRequest,
  PageOcrResult,
  PageOcrTiming
} from "@beep/file-processing/PageOcr/PageOcrSchema"
import type { PageOcrEngineShape } from "@beep/file-processing/PageOcr/PageOcrService"
import { PageOcrService, makePageOcrServiceLayer, recognizePage } from "@beep/file-processing/PageOcr/PageOcrService"

const hex = Str.repeat(64)("a")
const digest = ContentDigest.make(`sha256:${hex}`)
const operationId = OperationId.make(`operation:${hex}`)
const sourceArtifactId = ArtifactId.make(`artifact:${hex}`)
// Tesseract names its trained data by ISO 639-2 code, not by a reader's language tag.
const tesseractEnglish = "eng"

const imageInput = { bytes: new Uint8Array([137, 80, 78, 71]), digest, dpi: 300, mediaType: "image/png" }

const requestInput = {
  image: imageInput,
  languages: [tesseractEnglish],
  operationId,
  pageCount: 2,
  pageNumber: 1,
  sourceArtifactId,
  sourceDigest: digest,
  textFormat: "PlainText"
}

const acceptsRequest = flow(PageOcrRequest.decodeUnknownResult, Result.isSuccess)
const acceptsResult = flow(PageOcrResult.decodeUnknownResult, Result.isSuccess)

const modelIdentity = PageOcrModelIdentity.make({
  modelId: "example-org/example-ocr",
  projectorDigest: digest,
  quantization: "Q8_0",
  weightsDigest: digest
})

const visionIdentity = PageOcrEngineIdentity.make({
  engineId: "llama-server/example-ocr",
  family: "LlamaServer",
  model: modelIdentity,
  version: "b0000"
})

const baselineIdentity = PageOcrEngineIdentity.make({
  engineId: "tesseract/eng",
  family: "Tesseract",
  version: "5.5.3"
})

const makeRequest = (): PageOcrRequest =>
  PageOcrRequest.make({
    image: PageImage.make({ bytes: imageInput.bytes, digest, dpi: 300, mediaType: "image/png" }),
    languages: [tesseractEnglish],
    operationId,
    pageCount: 2,
    pageNumber: 1,
    sourceArtifactId,
    sourceDigest: digest,
    textFormat: "PlainText"
  })

const makeEngine = (input: { readonly identity: PageOcrEngineIdentity; readonly text: string }): PageOcrEngineShape => {
  const identity: PageOcrEngineShape["identity"] = input.identity
  const recognizePage: PageOcrEngineShape["recognizePage"] = (request) =>
    Effect.succeed(
      PageOcrResult.make({
        engine: identity,
        imageDigest: request.image.digest,
        operationId: request.operationId,
        pageNumber: request.pageNumber,
        sourceArtifactId: request.sourceArtifactId,
        sourceDigest: request.sourceDigest,
        text: input.text,
        textFormat: request.textFormat,
        timing: PageOcrTiming.make({ recognizeMillis: 12 }),
        warnings: []
      })
    )
  return { identity, recognizePage }
}

const baselineResultInput = {
  engine: { engineId: "tesseract/eng", family: "Tesseract", version: "5.5.3" },
  imageDigest: digest,
  operationId,
  pageNumber: 1,
  sourceArtifactId,
  sourceDigest: digest,
  textFormat: "PlainText",
  warnings: []
}

describe("@beep/file-processing PageOcr", () => {
  it("accepts a page number inside the page count", () => {
    assertTrue(acceptsRequest(requestInput))
  })

  it("rejects a page number past the page count", () => {
    assertFalse(acceptsRequest({ ...requestInput, pageNumber: 3 }))
  })

  it("rejects a zero page number", () => {
    assertFalse(acceptsRequest({ ...requestInput, pageNumber: 0 }))
  })

  it("rejects a confidence outside the unit interval", () => {
    const result = {
      ...baselineResultInput,
      confidence: 1.2,
      text: "Synthetic page text.",
      timing: { recognizeMillis: 850 }
    }

    assertFalse(acceptsResult(result))
    assertTrue(acceptsResult({ ...result, confidence: 0.93 }))
  })

  it("rejects an unknown warning", () => {
    assertFalse(
      acceptsResult({
        ...baselineResultInput,
        text: "",
        timing: { recognizeMillis: 1 },
        warnings: ["MadeUpWarning"]
      })
    )
  })

  it.layer(
    makePageOcrServiceLayer([
      makeEngine({ identity: baselineIdentity, text: "baseline text" }),
      makeEngine({ identity: visionIdentity, text: "vision text" })
    ]),
    { timeout: "30 seconds" }
  )("routes pages by engine id", (it) => {
    it.effect(
      "routes a page to the engine with the requested id and keeps its model identity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError, PageOcrService> {
        const result = yield* recognizePage("llama-server/example-ocr", makeRequest())
        const service = yield* PageOcrService
        const model = O.fromUndefinedOr(result.engine.model)

        assert.strictEqual(result.text, "vision text")
        assertSome(
          O.map(model, (identity) => identity.weightsDigest),
          digest
        )
        assertSome(
          O.flatMap(model, (identity) => O.fromUndefinedOr(identity.quantization)),
          "Q8_0"
        )
        assert.strictEqual(service.engines.length, 2)
      })
    )

    it.effect(
      "reads a page through the data-last form",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError, PageOcrService> {
        const result = yield* recognizePage(makeRequest())("tesseract/eng")

        assert.strictEqual(result.text, "baseline text")
      })
    )
  })

  it.layer(makePageOcrServiceLayer([makeEngine({ identity: visionIdentity, text: "vision text" })]), {
    timeout: "30 seconds"
  })("refuses an unknown engine id", (it) => {
    it.effect(
      "fails with EngineNotFound instead of substituting another engine",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrResult, PageOcrService> {
        const error = yield* Effect.flip(recognizePage("tesseract/eng", makeRequest()))

        assert.instanceOf(error, PageOcrError)
        assertTrue(PageOcrErrorReason.is.EngineNotFound(error.reason))
        assertSome(O.fromUndefinedOr(error.pageNumber), 1)
        assertSome(O.fromUndefinedOr(error.sourceArtifactId), sourceArtifactId)
      })
    )
  })
})
