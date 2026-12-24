/**
 * Page OCR request, result and engine identity schemas.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ArtifactId, ContentDigest, OperationId } from "../Artifact/Artifact.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Runtime families a page OCR engine can belong to.
 *
 * **Details**
 *
 * `Tesseract` is the CPU baseline. `LlamaServer` is a vision model served over an OpenAI-compatible HTTP endpoint.
 * `Transformers` is a vision model run in a Python process. `Test` is reserved for in-memory test engines.
 *
 * **Example** (Check the llama-server family)
 *
 * ```ts
 * import { PageOcrEngineFamily } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * PageOcrEngineFamily.is.LlamaServer("LlamaServer") // => true
 * ```
 *
 * @see {@link PageOcrEngineFamily.Encoded} for the input alternatives including `"Tesseract"` and `"LlamaServer"`
 * @category models
 */
export const PageOcrEngineFamily = LiteralKit(["Tesseract", "LlamaServer", "Transformers", "Test"]).pipe(
  $I.annotate("PageOcrEngineFamily", {
    description: "Runtime families a page OCR engine can belong to."
  })
)

export type PageOcrEngineFamily = typeof PageOcrEngineFamily.Type

export declare namespace PageOcrEngineFamily {
  /**
   * Encoded representation of {@link PageOcrEngineFamily}.
   *
   * @see {@link PageOcrEngineFamily} for the schema that distinguishes the cases including `"Tesseract"` and `"LlamaServer"`
   * @category models
   */
  export type Encoded = "Tesseract" | "LlamaServer" | "Transformers" | "Test"
}

/**
 * Text layout produced for one recognized page.
 *
 * **Example** (Check the Markdown format)
 *
 * ```ts
 * import { PageOcrTextFormat } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * PageOcrTextFormat.is.Markdown("Markdown") // => true
 * ```
 *
 * @see {@link PageOcrTextFormat.Encoded} for the input alternatives `"PlainText"` and `"Markdown"`
 * @category models
 */
export const PageOcrTextFormat = LiteralKit(["PlainText", "Markdown"]).pipe(
  $I.annotate("PageOcrTextFormat", {
    description: "Text layout produced for one recognized page."
  })
)

export type PageOcrTextFormat = typeof PageOcrTextFormat.Type

export declare namespace PageOcrTextFormat {
  /**
   * Encoded representation of {@link PageOcrTextFormat}.
   *
   * @see {@link PageOcrTextFormat} for the schema that distinguishes the cases `"PlainText"` and `"Markdown"`
   * @category models
   */
  export type Encoded = "PlainText" | "Markdown"
}

/**
 * Raster encodings accepted for a rendered page image.
 *
 * **Example** (Check the PNG media type)
 *
 * ```ts
 * import { PageImageMediaType } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * PageImageMediaType.is["image/png"]("image/png") // => true
 * ```
 *
 * @see {@link PageImageMediaType.Encoded} for the `"image/png" | "image/jpeg" | "image/tiff"` input
 * @category models
 */
export const PageImageMediaType =
  // literal-case: these are MIME media types, read and written as the registry spells them
  LiteralKit(["image/png", "image/jpeg", "image/tiff"]).pipe(
    $I.annotate("PageImageMediaType", {
      description: "Raster encodings accepted for a rendered page image."
    })
  )

export type PageImageMediaType = typeof PageImageMediaType.Type

export declare namespace PageImageMediaType {
  /**
   * Encoded representation of {@link PageImageMediaType}.
   *
   * @see {@link PageImageMediaType} for the schema that checks the `"image/png" | "image/jpeg" | "image/tiff"` input
   * @category models
   */
  export type Encoded = "image/png" | "image/jpeg" | "image/tiff"
}

/**
 * Machine-readable condition reported for one recognized page.
 *
 * **Details**
 *
 * Vision models fail differently from classical OCR: they can stop at the token limit, loop on a phrase, or return
 * nothing for a page that has text. A caller uses these to decide whether the page text may replace an earlier
 * reading.
 *
 * **Example** (Check the truncation warning)
 *
 * ```ts
 * import { PageOcrWarning } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * PageOcrWarning.is.OutputTruncated("OutputTruncated") // => true
 * ```
 *
 * @see {@link PageOcrWarning.Encoded} for the input alternatives including `"OutputTruncated"` and `"RepetitionSuspected"`
 * @category models
 */
export const PageOcrWarning = LiteralKit([
  "OutputTruncated",
  "RepetitionSuspected",
  "EmptyOutput",
  "LowConfidence"
]).pipe(
  $I.annotate("PageOcrWarning", {
    description: "Machine-readable condition reported for one recognized page."
  })
)

export type PageOcrWarning = typeof PageOcrWarning.Type

export declare namespace PageOcrWarning {
  /**
   * Encoded representation of {@link PageOcrWarning}.
   *
   * @see {@link PageOcrWarning} for the schema that distinguishes the cases including `"OutputTruncated"` and `"RepetitionSuspected"`
   * @category models
   */
  export type Encoded = "OutputTruncated" | "RepetitionSuspected" | "EmptyOutput" | "LowConfidence"
}

const NonNegativeMillis = S.Finite.check(S.isGreaterThanOrEqualTo(0))

const UnitInterval = S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))

/**
 * Identity of the model weights a page OCR engine ran, pinned by content digest.
 *
 * **Details**
 *
 * `weightsDigest` is the SHA-256 of the weights file, so two runs under the same `modelId` with different
 * quantizations or revisions stay distinguishable. `projectorDigest` covers the separate vision projector file that
 * GGUF vision models ship.
 *
 * **Example** (Identify a quantized vision model)
 *
 * ```ts
 * import { ContentDigest } from "@beep/file-processing/Artifact/Artifact"
 * import { PageOcrModelIdentity } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import * as Str from "effect/String"
 *
 * const model = PageOcrModelIdentity.make({
 *   modelId: "example-org/example-ocr",
 *   quantization: "Q8_0",
 *   weightsDigest: ContentDigest.make(`sha256:${Str.repeat(64)("a")}`)
 * })
 * model.quantization // => "Q8_0"
 * ```
 *
 * @see {@link PageOcrModelIdentity.Encoded} for fields such as `modelId` and `projectorDigest`
 * @category models
 */
export class PageOcrModelIdentity extends S.Opaque<PageOcrModelIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    modelId: S.NonEmptyString,
    projectorDigest: S.optionalKey(ContentDigest),
    quantization: S.optionalKey(S.NonEmptyString),
    revision: S.optionalKey(S.NonEmptyString),
    weightsDigest: ContentDigest
  }).pipe(
    $I.annotate("PageOcrModelIdentity", {
      description: "Identity of the model weights a page OCR engine ran, pinned by content digest."
    })
  )
) {}

export declare namespace PageOcrModelIdentity {
  /**
   * Encoded representation of {@link PageOcrModelIdentity}.
   *
   * @see {@link PageOcrModelIdentity} for the schema that checks fields such as `modelId` and `projectorDigest`
   * @category models
   */
  export interface Encoded {
    readonly modelId: string
    readonly projectorDigest?: ContentDigest.Encoded
    readonly quantization?: string
    readonly revision?: string
    readonly weightsDigest: ContentDigest.Encoded
  }
}

/**
 * Identity of the engine, runtime version and model that produced a page text.
 *
 * **Details**
 *
 * `engineId` names one configured engine (for example a served model), and `version` is the version of the runtime
 * that executed it. `model` is absent for engines without separate weights.
 *
 * **Example** (Identify the CPU baseline engine)
 *
 * ```ts
 * import { PageOcrEngineIdentity } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * const engine = PageOcrEngineIdentity.make({
 *   engineId: "tesseract/eng",
 *   family: "Tesseract",
 *   version: "5.5.3"
 * })
 * engine.family // => "Tesseract"
 * ```
 *
 * @see {@link PageOcrEngineIdentity.Encoded} for fields such as `engineId` and `family`
 * @category models
 */
export class PageOcrEngineIdentity extends S.Opaque<PageOcrEngineIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    engineId: S.NonEmptyString,
    family: PageOcrEngineFamily,
    model: S.optionalKey(PageOcrModelIdentity),
    version: S.NonEmptyString
  }).pipe(
    $I.annotate("PageOcrEngineIdentity", {
      description: "Identity of the engine, runtime version and model that produced a page text."
    })
  )
) {}

export declare namespace PageOcrEngineIdentity {
  /**
   * Encoded representation of {@link PageOcrEngineIdentity}.
   *
   * @see {@link PageOcrEngineIdentity} for the schema that checks fields such as `engineId` and `family`
   * @category models
   */
  export interface Encoded {
    readonly engineId: string
    readonly family: PageOcrEngineFamily.Encoded
    readonly model?: PageOcrModelIdentity.Encoded
    readonly version: string
  }
}

/**
 * One rendered page image, with the digest of its bytes and its render resolution.
 *
 * **Details**
 *
 * `digest` is the SHA-256 of `bytes`. It ties a result to the exact raster the engine saw, so a later re-render at
 * another resolution is a different input.
 *
 * **Example** (Describe a rendered page)
 *
 * ```ts
 * import { ContentDigest } from "@beep/file-processing/Artifact/Artifact"
 * import { PageImage } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import * as Str from "effect/String"
 *
 * const image = PageImage.make({
 *   bytes: new Uint8Array([137, 80, 78, 71]),
 *   digest: ContentDigest.make(`sha256:${Str.repeat(64)("b")}`),
 *   dpi: 300,
 *   mediaType: "image/png"
 * })
 * image.dpi // => 300
 * ```
 *
 * @see {@link PageImage.Encoded} for fields such as `bytes` and `digest`
 * @category models
 */
export class PageImage extends S.Opaque<PageImage, { readonly brand: unique symbol }>()(
  S.Struct({
    bytes: S.Uint8Array,
    digest: ContentDigest,
    dpi: S.optionalKey(PosInt),
    mediaType: PageImageMediaType
  }).pipe(
    $I.annotate("PageImage", {
      description: "One rendered page image, with the digest of its bytes and its render resolution."
    })
  )
) {}

export declare namespace PageImage {
  /**
   * Encoded representation of {@link PageImage}.
   *
   * @see {@link PageImage} for the schema that checks fields such as `bytes` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly bytes: Uint8Array
    readonly digest: ContentDigest.Encoded
    readonly dpi?: PosInt.Encoded
    readonly mediaType: PageImageMediaType.Encoded
  }
}

class PageOcrRequestBase extends S.Opaque<PageOcrRequestBase, { readonly brand: unique symbol }>()(
  S.Struct({
    image: PageImage,
    languages: S.Array(S.NonEmptyString),
    maxOutputChars: S.optionalKey(PosInt),
    operationId: OperationId,
    pageCount: PosInt,
    pageNumber: PosInt,
    sourceArtifactId: ArtifactId,
    sourceDigest: ContentDigest,
    textFormat: PageOcrTextFormat
  }).pipe(
    $I.annotate("PageOcrRequestBase", {
      description: "The fields of a page read request, before the page number is checked against the page count."
    })
  )
) {}

/**
 * Request to read the text of one rendered page of a source artifact.
 *
 * **Details**
 *
 * `pageNumber` is one-based and must not exceed `pageCount`. A single image source is a one-page document.
 * `languages` carries ISO 639-2 codes for engines that take a language hint; engines that do not may ignore it.
 *
 * **Example** (Request the first page of a two-page scan)
 *
 * ```ts
 * import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { PageImage, PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import * as Str from "effect/String"
 *
 * const hex = Str.repeat(64)("c")
 * const request = PageOcrRequest.make({
 *   image: PageImage.make({
 *     bytes: new Uint8Array([137, 80, 78, 71]),
 *     digest: ContentDigest.make(`sha256:${hex}`),
 *     mediaType: "image/png"
 *   }),
 *   languages: ["eng"],
 *   operationId: OperationId.make(`operation:${hex}`),
 *   pageCount: 2,
 *   pageNumber: 1,
 *   sourceArtifactId: ArtifactId.make(`artifact:${hex}`),
 *   sourceDigest: ContentDigest.make(`sha256:${hex}`),
 *   textFormat: "PlainText"
 * })
 * request.pageNumber // => 1
 * ```
 *
 * @see {@link PageOcrRequest.Encoded} for fields such as `image` and `languages`
 * @category models
 */
export const PageOcrRequest = PageOcrRequestBase.check(
  S.makeFilter(
    ({ pageCount, pageNumber }: { readonly pageCount: number; readonly pageNumber: number }) =>
      pageNumber <= pageCount ? undefined : "Expected pageNumber to be less than or equal to pageCount.",
    {
      title: "Page OCR Request Page Range",
      description: "Checks that the one-based page number does not exceed the page count."
    }
  )
).pipe(
  $I.annotate("PageOcrRequest", {
    description: "Request to read the text of one rendered page of a source artifact."
  }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

export type PageOcrRequest = typeof PageOcrRequest.Type

export declare namespace PageOcrRequest {
  /**
   * Encoded representation of {@link PageOcrRequest}.
   *
   * @see {@link PageOcrRequest} for the schema that checks fields such as `image` and `languages`
   * @category models
   */
  export interface Encoded {
    readonly image: PageImage.Encoded
    readonly languages: ReadonlyArray<string>
    readonly maxOutputChars?: PosInt.Encoded
    readonly operationId: OperationId.Encoded
    readonly pageCount: PosInt.Encoded
    readonly pageNumber: PosInt.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly sourceDigest: ContentDigest.Encoded
    readonly textFormat: PageOcrTextFormat.Encoded
  }
}

/**
 * Wall-clock milliseconds spent rendering and recognizing one page.
 *
 * **Example** (Record recognition time)
 *
 * ```ts
 * import { PageOcrTiming } from "@beep/file-processing/PageOcr/PageOcrSchema"
 *
 * PageOcrTiming.make({ recognizeMillis: 850 }).recognizeMillis // => 850
 * ```
 *
 * @see {@link PageOcrTiming.Encoded} for the `recognizeMillis` and `renderMillis` fields
 * @category models
 */
export class PageOcrTiming extends S.Opaque<PageOcrTiming, { readonly brand: unique symbol }>()(
  S.Struct({
    recognizeMillis: NonNegativeMillis,
    renderMillis: S.optionalKey(NonNegativeMillis)
  }).pipe(
    $I.annotate("PageOcrTiming", {
      description: "Wall-clock milliseconds spent rendering and recognizing one page."
    })
  )
) {}

export declare namespace PageOcrTiming {
  /**
   * Encoded representation of {@link PageOcrTiming}.
   *
   * @see {@link PageOcrTiming} for the schema that checks the `recognizeMillis` and `renderMillis` fields
   * @category models
   */
  export interface Encoded {
    readonly recognizeMillis: number
    readonly renderMillis?: number
  }
}

/**
 * Text read from one page together with the engine identity, timing and warnings.
 *
 * **Details**
 *
 * `confidence` is a mean in `[0, 1]` and is present only when the engine reports one: Tesseract does, most vision
 * models do not. `imageDigest` repeats the request image digest so a stored result is self-describing.
 *
 * **Example** (Record a recognized page)
 *
 * ```ts
 * import { ArtifactId, ContentDigest, OperationId } from "@beep/file-processing/Artifact/Artifact"
 * import { PageOcrEngineIdentity, PageOcrResult, PageOcrTiming } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import * as Str from "effect/String"
 *
 * const hex = Str.repeat(64)("d")
 * const result = PageOcrResult.make({
 *   confidence: 0.93,
 *   engine: PageOcrEngineIdentity.make({ engineId: "tesseract/eng", family: "Tesseract", version: "5.5.3" }),
 *   imageDigest: ContentDigest.make(`sha256:${hex}`),
 *   operationId: OperationId.make(`operation:${hex}`),
 *   pageNumber: 1,
 *   sourceArtifactId: ArtifactId.make(`artifact:${hex}`),
 *   sourceDigest: ContentDigest.make(`sha256:${hex}`),
 *   text: "Synthetic page text.",
 *   textFormat: "PlainText",
 *   timing: PageOcrTiming.make({ recognizeMillis: 850 }),
 *   warnings: []
 * })
 * result.engine.engineId // => "tesseract/eng"
 * ```
 *
 * @see {@link PageOcrResult.Encoded} for fields such as `confidence` and `engine`
 * @see {@link PageOcrRequest} for the page sent to the OCR engine
 * @category models
 */
export class PageOcrResult extends S.Opaque<PageOcrResult, { readonly brand: unique symbol }>()(
  S.Struct({
    confidence: S.optionalKey(UnitInterval),
    engine: PageOcrEngineIdentity,
    imageDigest: ContentDigest,
    operationId: OperationId,
    pageNumber: PosInt,
    sourceArtifactId: ArtifactId,
    sourceDigest: ContentDigest,
    text: S.String,
    textFormat: PageOcrTextFormat,
    timing: PageOcrTiming,
    warnings: S.Array(PageOcrWarning)
  }).pipe(
    $I.annotate("PageOcrResult", {
      description: "Text read from one page together with the engine identity, timing and warnings."
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(PageOcrResult)
}

export declare namespace PageOcrResult {
  /**
   * Encoded representation of {@link PageOcrResult}.
   *
   * @see {@link PageOcrResult} for the schema that checks fields such as `confidence` and `engine`
   * @category models
   */
  export interface Encoded {
    readonly confidence?: number
    readonly engine: PageOcrEngineIdentity.Encoded
    readonly imageDigest: ContentDigest.Encoded
    readonly operationId: OperationId.Encoded
    readonly pageNumber: PosInt.Encoded
    readonly sourceArtifactId: ArtifactId.Encoded
    readonly sourceDigest: ContentDigest.Encoded
    readonly text: string
    readonly textFormat: PageOcrTextFormat.Encoded
    readonly timing: PageOcrTiming.Encoded
    readonly warnings: ReadonlyArray<PageOcrWarning.Encoded>
  }
}
