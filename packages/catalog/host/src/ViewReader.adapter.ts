/**
 * The table assistant's `ViewReader`, answered by a real model: over OpenRouter.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"
import type * as Headers from "effect/http/Headers"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { ModelTools, OpenRouter } from "@beep/openrouter/OpenRouter"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { ViewReaderOff, readerFor } from "@inventory/catalog-domain/Assistant/ViewReader.memory"
import type { ViewReaderShape } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { ViewReader } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { ViewReading } from "@inventory/catalog-domain/Assistant/values/ViewReading.value"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import { askQuestion, modelAvailability, withModelSettings } from "./Model.adapter.ts"

/**
 * `ViewReader` over OpenRouter: the model service's availability, and one structured answer held to `ViewCommand`.
 *
 * **Details**
 *
 * A model that cannot answer, or whose answer does not fit `ViewCommand`, fails `AiUnavailable` as the port says it,
 * so the assistant answers by the rules with the reason. The provider's own text is never passed on.
 *
 * @category layers
 */
export const ViewReaderOpenRouter = Layer.effect(
  ViewReader,
  Effect.gen(function* () {
    const router = yield* OpenRouter
    return readerFor({
      status: modelAvailability(router.status),
      ask: (question) => askQuestion({ router, question, schema: ViewCommand })
    })
  })
)

/**
 * The table reader with the model Worker's settings.
 *
 * @category layers
 */
export const ViewReaderFromSettings = withModelSettings({ off: ViewReaderOff, live: ViewReaderOpenRouter })

/**
 * The private model operation reached after the site takes one allowance.
 *
 * @category constants
 */
export const assistantPath = "/catalog/server/assistant/view"

const Reading = S.toCodecJson(S.Result(ViewReading, AiUnavailable))

/**
 * Enable the member reads only while answering this table request.
 *
 * @category constructors
 */
export const hostedReader =
  (options: {
    readonly reader: ViewReaderShape
    readonly toolkit: Toolkit.WithHandler<Record<string, Tool.Any>>
  }): ViewReaderShape["read"] =>
  (payload) =>
    options.reader.read(payload).pipe(Effect.provideService(ModelTools, O.some(options.toolkit)))

/**
 * Authenticate the binding request before asking a model. Each tool authenticates again on the member API.
 *
 * @category programs
 */
export const serveAssistant = Effect.fnUntraced(function* (
  options: Parameters<typeof hostedReader>[0] & { readonly sessions: SessionLookup["Service"] }
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.method !== "POST") return HttpServerResponse.empty({ status: 405 })
  return yield* options.sessions.verdictOf(request.headers).pipe(
    Effect.andThen(HttpServerRequest.schemaBodyJson(ViewRequest)),
    Effect.flatMap((payload) => hostedReader(options)(payload).pipe(Effect.result)),
    Effect.flatMap(HttpServerResponse.schemaJson(Reading)),
    Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 403 }))
  )
})

/**
 * Read the model's answer through the private binding. Transport failures leave the rules available.
 *
 * @category constructors
 */
export const remoteReader = (options: {
  readonly http: HttpClient.HttpClient
  readonly origin: string
  readonly headers: Effect.Effect<Headers.Headers>
}): ViewReaderShape["read"] =>
  Effect.fn("ViewReader.remote")(function* (payload: ViewRequest): Effect.fn.Return<ViewReading, AiUnavailable> {
    const headers = yield* options.headers
    const result = yield* HttpClientRequest.post(options.origin + assistantPath).pipe(
      HttpClientRequest.setHeaders(headers),
      HttpClientRequest.schemaBodyJson(ViewRequest)(payload),
      Effect.flatMap(options.http.execute),
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Reading)),
      Effect.mapError(() => aiUnavailable({ kind: "Down", retryable: true }))
    )
    return yield* Effect.fromResult(result)
  })
