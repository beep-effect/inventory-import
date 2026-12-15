/**
 * Page OCR engine and service contracts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { $I } from "../internal/identity.ts"
import { PageOcrError } from "./PageOcr.errors.ts"
import type { PageOcrEngineIdentity, PageOcrRequest, PageOcrResult } from "./PageOcr.schema.ts"

/**
 * Contract a driver implements to expose one OCR engine.
 *
 * **Details**
 *
 * An engine reads exactly one page per call and owns its own timeout and output limit. `identity` is fixed for the
 * lifetime of the engine value: a driver that swaps model weights builds a new engine.
 *
 * **Example** (Implement an in-memory engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import {
 *   PageOcrEngineIdentity,
 *   PageOcrResult,
 *   PageOcrTiming
 * } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import type { PageOcrEngineShape } from "@beep/file-processing/PageOcr/PageOcrService"
 *
 * const identity: PageOcrEngineShape["identity"] = PageOcrEngineIdentity.make({
 *   engineId: "test/echo",
 *   family: "Test",
 *   version: "1"
 * })
 * const recognizePage: PageOcrEngineShape["recognizePage"] = (request) =>
 *   Effect.succeed(
 *     PageOcrResult.make({
 *       engine: identity,
 *       imageDigest: request.image.digest,
 *       operationId: request.operationId,
 *       pageNumber: request.pageNumber,
 *       sourceArtifactId: request.sourceArtifactId,
 *       sourceDigest: request.sourceDigest,
 *       text: "",
 *       textFormat: request.textFormat,
 *       timing: PageOcrTiming.make({ recognizeMillis: 0 }),
 *       warnings: ["EmptyOutput"]
 *     })
 *   )
 * const engine: PageOcrEngineShape = { identity, recognizePage }
 * engine.identity.engineId // => "test/echo"
 * ```
 *
 * @category services
 */
export interface PageOcrEngineShape {
  readonly identity: PageOcrEngineIdentity
  readonly recognizePage: (request: PageOcrRequest) => Effect.Effect<PageOcrResult, PageOcrError>
}

/**
 * Capability contract for reading pages with a named engine.
 *
 * **Details**
 *
 * `recognizePage` is dual, the engine id first: `recognizePage(engineId, request)` or
 * `recognizePage(request)(engineId)`.
 *
 * **Example** (Count the configured engines)
 *
 * ```ts
 * import type { PageOcrServiceShape } from "@beep/file-processing/PageOcr/PageOcrService"
 *
 * const engineCount = (service: PageOcrServiceShape): number => service.engines.length
 * typeof engineCount // => "function"
 * ```
 *
 * @category services
 */
export interface PageOcrServiceShape {
  readonly engines: ReadonlyArray<PageOcrEngineIdentity>
  /** Reads one page with the engine that has the given id, never another engine. */
  readonly recognizePage: {
    /**
     * Data-last: fix the request, then name the engine.
     *
     * **Example** (Read a page once the engine is chosen)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import type { PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
     * import type { PageOcrServiceShape } from "@beep/file-processing/PageOcr/PageOcrService"
     *
     * const readWith = (service: PageOcrServiceShape, request: PageOcrRequest) =>
     *   Effect.succeed("tesseract/eng").pipe(Effect.flatMap(service.recognizePage(request)))
     * typeof readWith // => "function"
     * ```
     */
    (request: PageOcrRequest): (self: string) => Effect.Effect<PageOcrResult, PageOcrError>
    /**
     * Data-first: the engine id and the request.
     *
     * **Example** (Read a page with the CPU baseline)
     *
     * ```ts
     * import type { PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
     * import type { PageOcrServiceShape } from "@beep/file-processing/PageOcr/PageOcrService"
     *
     * const read = (service: PageOcrServiceShape, request: PageOcrRequest) =>
     *   service.recognizePage("tesseract/eng", request)
     * typeof read // => "function"
     * ```
     */
    (self: string, request: PageOcrRequest): Effect.Effect<PageOcrResult, PageOcrError>
  }
}

/**
 * Service tag for the page OCR capability.
 *
 * **Example** (Require the service in a program)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { PageOcrService } from "@beep/file-processing/PageOcr/PageOcrService"
 *
 * const program = Effect.gen(function* () {
 *   const service = yield* PageOcrService
 *   return service.engines.length
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class PageOcrService extends Context.Service<PageOcrService, PageOcrServiceShape>()($I.id("PageOcrService")) {}

/**
 * Reads one page with the engine that has the given id.
 *
 * **Example** (Build a page read program)
 *
 * ```ts
 * import type { PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
 * import { recognizePage } from "@beep/file-processing/PageOcr/PageOcrService"
 *
 * const read = (request: PageOcrRequest) => recognizePage("tesseract/eng", request)
 * typeof read // => "function"
 * ```
 *
 * @category programs
 */
export const recognizePage: {
  /**
   * Data-last: fix the request, then name the engine.
   *
   * **Example** (Read one request with a chosen engine)
   *
   * ```ts
   * import type { PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
   * import { recognizePage } from "@beep/file-processing/PageOcr/PageOcrService"
   *
   * const withEngine = (request: PageOcrRequest) => recognizePage(request)
   * typeof withEngine // => "function"
   * ```
   */
  (request: PageOcrRequest): (engineId: string) => Effect.Effect<PageOcrResult, PageOcrError, PageOcrService>
  /**
   * Data-first: the engine id and the request.
   *
   * **Example** (Read with the CPU baseline)
   *
   * ```ts
   * import type { PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
   * import { recognizePage } from "@beep/file-processing/PageOcr/PageOcrService"
   *
   * const read = (request: PageOcrRequest) => recognizePage("tesseract/eng", request)
   * typeof read // => "function"
   * ```
   */
  (engineId: string, request: PageOcrRequest): Effect.Effect<PageOcrResult, PageOcrError, PageOcrService>
} = dual(
  2,
  Effect.fn("PageOcr.recognizePage")(function* (
    engineId: string,
    request: PageOcrRequest
  ): Effect.fn.Return<PageOcrResult, PageOcrError, PageOcrService> {
    const service = yield* PageOcrService
    return yield* service.recognizePage(engineId, request)
  })
)

/**
 * Builds the page OCR service from a fixed set of engines.
 *
 * **Details**
 *
 * Routing is by exact `engineId`. An unknown id fails with `EngineNotFound`; the service never substitutes another
 * engine, because a stored page text must name the engine that actually produced it. When two engines share an id the
 * first one wins.
 *
 * **Example** (Provide a service with no engines)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { makePageOcrServiceLayer } from "@beep/file-processing/PageOcr/PageOcrService"
 *
 * Layer.isLayer(makePageOcrServiceLayer([])) // => true
 * ```
 *
 * @category layers
 */
export const makePageOcrServiceLayer = (configured: ReadonlyArray<PageOcrEngineShape>): Layer.Layer<PageOcrService> =>
  Layer.sync(PageOcrService, () => {
    const recognizePage: PageOcrServiceShape["recognizePage"] = dual(
      2,
      Effect.fn("PageOcrService.recognizePage")(function* (
        engineId: string,
        request: PageOcrRequest
      ): Effect.fn.Return<PageOcrResult, PageOcrError> {
        const engine = A.findFirst(configured, (candidate) => candidate.identity.engineId === engineId)
        return yield* O.match(engine, {
          onNone: () =>
            Effect.fail(
              PageOcrError.fromReason("EngineNotFound", {
                message: `No page OCR engine is configured with id "${engineId}".`,
                operationId: request.operationId,
                pageNumber: request.pageNumber,
                sourceArtifactId: request.sourceArtifactId
              })
            ),
          onSome: (found) => found.recognizePage(request)
        })
      })
    )
    const engines: PageOcrServiceShape["engines"] = A.map(configured, (engine) => engine.identity)
    return PageOcrService.of({ engines, recognizePage })
  })
