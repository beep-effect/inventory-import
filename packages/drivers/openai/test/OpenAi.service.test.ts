/**
 * The OpenAI layers against an HTTP client double: the requests they send (address, key, body), the answers they read
 * back, the model ids they take from the environment, and the failures they raise. No test calls OpenAI.
 *
 * @packageDocumentation
 */

import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import { describe, it } from "@effect/vitest"
import { assertInclude, assertInstanceOf, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AiError from "effect/ai/AiError"
import * as EmbeddingModel from "effect/ai/EmbeddingModel"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Model from "effect/ai/Model"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import {
  OpenAiLanguageModelLive,
  OpenAiLive,
  makeOpenAiEmbeddingModelLayer,
  makeOpenAiEmbeddingModelLive,
  makeOpenAiLanguageModelLayer
} from "@beep/openai/OpenAi"
import {
  OPENAI_API_KEY_ENV,
  OPENAI_DEFAULT_EMBEDDING_MODEL,
  OPENAI_DEFAULT_MODEL,
  OPENAI_EMBEDDING_MODEL_ENV,
  OPENAI_MODEL_ENV,
  OpenAiEmbeddingModelOptions,
  OpenAiLanguageModelOptions
} from "@beep/openai/OpenAiConfig"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $T } from "./support/identity.ts"

/** The embeddings answer the double sends: two vectors, out of order, and seven prompt tokens. */
const embeddingsAnswer =
  '{"data":[{"index":1,"embedding":[20,21],"object":"embedding"},{"index":0,"embedding":[10,11],"object":"embedding"}],"model":"text-embedding-3-small","object":"list","usage":{"prompt_tokens":7,"total_tokens":7}}'

/** The Responses API answer the double sends: a completed response with no output. */
const responsesAnswer =
  '{"created_at":1,"error":null,"id":"resp_fixture","incomplete_details":null,"instructions":null,"metadata":null,"model":"gpt-4.1-mini","object":"response","output":[],"parallel_tool_calls":false,"status":"completed","temperature":null,"tool_choice":"auto","tools":[],"top_p":null}'

/**
 * The fields of an embeddings request a test reads.
 *
 * @category models
 */
class EmbeddingRequestBody extends S.Opaque<EmbeddingRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({
    dimensions: S.Finite,
    input: S.Array(S.String),
    model: S.NonEmptyString
  }).pipe($T.annotate("EmbeddingRequestBody", { description: "The fields of an embeddings request a test reads." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

declare namespace EmbeddingRequestBody {
  /**
   * Encoded representation of {@link EmbeddingRequestBody}.
   *
   * @category models
   */
  export interface Encoded {
    readonly dimensions: number
    readonly input: ReadonlyArray<string>
    readonly model: string
  }
}

/**
 * The field of a Responses API request a test reads.
 *
 * @category models
 */
class LanguageRequestBody extends S.Opaque<LanguageRequestBody, { readonly brand: unique symbol }>()(
  S.Struct({ model: S.NonEmptyString }).pipe(
    $T.annotate("LanguageRequestBody", { description: "The field of a Responses API request a test reads." })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

declare namespace LanguageRequestBody {
  /**
   * Encoded representation of {@link LanguageRequestBody}.
   *
   * @category models
   */
  export interface Encoded {
    readonly model: string
  }
}

/** What the request capture offers: the last request the double answered. */
interface RequestCaptureShape {
  readonly last: Effect.Effect<HttpClientRequest.HttpClientRequest, Cause.NoSuchElementError>
}

/** The last request the HTTP client double answered. */
class RequestCapture extends Context.Service<RequestCapture, RequestCaptureShape>()($T.id("RequestCapture")) {}

/** What the metadata fixture read from two live layers: the model names and the vector size. */
interface ModelMetadataShape {
  readonly languageModelName: string
  readonly embeddingModelName: string
  readonly dimensions: number
}

/** The model names and vector size two live layers resolved from a fixture environment. */
class ModelMetadata extends Context.Service<ModelMetadata, ModelMetadataShape>()($T.id("ModelMetadata")) {}

/** A config provider over the given environment; an empty value counts as unset. */
const configFrom = (env: R.ReadonlyRecord<string, string>): Layer.Layer<never> =>
  ConfigProvider.layer(ConfigProvider.fromEnv({ env }))

/** The request body's text, when the client sent it as bytes. */
const bodyText = (body: HttpBody.HttpBody): O.Option<string> =>
  body instanceof HttpBody.Uint8Array ? O.some(new TextDecoder().decode(body.body)) : O.none()

/**
 * An OpenAI client whose HTTP double answers every request with the given JSON text, and the capture of the last
 * request it answered.
 */
const answeringClient = Effect.fnUntraced(function* (
  answer: string
): Effect.fn.Return<Layer.Layer<OpenAiClient.OpenAiClient | RequestCapture>> {
  const seen = yield* Ref.make(O.none<HttpClientRequest.HttpClientRequest>())
  const double = HttpClient.make((request) =>
    Ref.set(seen, O.some(request)).pipe(
      Effect.as(
        HttpClientResponse.fromWeb(
          request,
          new Response(answer, { headers: { "content-type": "application/json" }, status: 200 })
        )
      )
    )
  )
  const capture = Layer.sync(RequestCapture, () => {
    const last: RequestCaptureShape["last"] = Ref.get(seen).pipe(Effect.flatMap(Effect.fromOption))
    return RequestCapture.of({ last })
  })
  return Layer.merge(
    OpenAiClient.layer({ apiKey: Redacted.make("fixture") }).pipe(
      Layer.provide(Layer.succeed(HttpClient.HttpClient, double))
    ),
    capture
  )
})

const embeddingFixture = Layer.unwrap(
  answeringClient(embeddingsAnswer).pipe(
    Effect.map((client) =>
      makeOpenAiEmbeddingModelLayer(OpenAiEmbeddingModelOptions.make({ dimensions: 2 })).pipe(
        Layer.provideMerge(client)
      )
    )
  )
)

const languageFixture = Layer.unwrap(
  answeringClient(responsesAnswer).pipe(
    Effect.map((client) =>
      makeOpenAiLanguageModelLayer(OpenAiLanguageModelOptions.make({ model: "gpt-4.1-mini" })).pipe(
        Layer.provideMerge(client)
      )
    )
  )
)

const malformedFixture = Layer.unwrap(
  answeringClient('{"data":"invalid"}').pipe(
    Effect.map((client) =>
      makeOpenAiEmbeddingModelLayer(OpenAiEmbeddingModelOptions.make({ dimensions: 2 })).pipe(Layer.provide(client))
    )
  )
)

/** The model names and vector size the live layers resolve from the given environments. */
const resolvedMetadata = Effect.fnUntraced(function* (input: {
  readonly languageEnv: R.ReadonlyRecord<string, string>
  readonly embeddingEnv: R.ReadonlyRecord<string, string>
  readonly dimensions: number
}): Effect.fn.Return<ModelMetadataShape, Config.ConfigError | S.SchemaError, Scope.Scope> {
  const languageContext = yield* Layer.build(OpenAiLanguageModelLive.pipe(Layer.provide(configFrom(input.languageEnv))))
  const embeddingContext = yield* Layer.build(
    makeOpenAiEmbeddingModelLive(input.dimensions).pipe(Layer.provide(configFrom(input.embeddingEnv)))
  )
  const languageModelName: ModelMetadataShape["languageModelName"] = Context.get(languageContext, Model.ModelName)
  const embeddingModelName: ModelMetadataShape["embeddingModelName"] = Context.get(embeddingContext, Model.ModelName)
  const dimensions: ModelMetadataShape["dimensions"] = Context.get(embeddingContext, EmbeddingModel.Dimensions)
  return ModelMetadata.of({ languageModelName, embeddingModelName, dimensions })
})

const keyOnly = R.singleton(OPENAI_API_KEY_ENV, "fixture")

const defaultMetadataFixture = Layer.effect(
  ModelMetadata,
  resolvedMetadata({ languageEnv: keyOnly, embeddingEnv: keyOnly, dimensions: 2 })
)

const overridesEnv = {
  [OPENAI_API_KEY_ENV]: "fixture",
  [OPENAI_EMBEDDING_MODEL_ENV]: "text-embedding-3-large",
  [OPENAI_MODEL_ENV]: "gpt-4.1-mini"
}

const overrideMetadataFixture = Layer.effect(
  ModelMetadata,
  resolvedMetadata({ languageEnv: overridesEnv, embeddingEnv: overridesEnv, dimensions: 3 })
)

const blankMetadataFixture = Layer.effect(
  ModelMetadata,
  resolvedMetadata({
    languageEnv: { [OPENAI_API_KEY_ENV]: "fixture", [OPENAI_MODEL_ENV]: "" },
    embeddingEnv: { [OPENAI_API_KEY_ENV]: "fixture", [OPENAI_EMBEDDING_MODEL_ENV]: "" },
    dimensions: 2
  })
)

describe("OpenAI model Layers", () => {
  it.layer(embeddingFixture, { timeout: "5 seconds" })("embedding model over the HTTP double", (it) => {
    it.effect(
      "provides Dimensions and round-trips embedMany through a stubbed HttpClient",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        AiError.AiError | Cause.NoSuchElementError | S.SchemaError,
        EmbeddingModel.EmbeddingModel | EmbeddingModel.Dimensions | RequestCapture
      > {
        const providedDimensions = yield* EmbeddingModel.Dimensions
        const model = yield* EmbeddingModel.EmbeddingModel
        const response = yield* model.embedMany(["first", "second"])
        const capture = yield* RequestCapture
        const request = yield* capture.last
        const body = yield* Effect.fromOption(bodyText(request.body)).pipe(
          Effect.flatMap(EmbeddingRequestBody.FromJson.decodeEffect)
        )
        const vectors = A.map(response.embeddings, (embedding) => embedding.vector)

        strictEqual(providedDimensions, 2)
        strictEqual(request.method, "POST")
        strictEqual(request.url, "https://api.openai.com/v1/embeddings")
        deepStrictEqual(O.fromUndefinedOr(request.headers.authorization), O.some("Bearer fixture"))
        strictEqual(body.dimensions, 2)
        deepStrictEqual(body.input, ["first", "second"])
        strictEqual(body.model, "text-embedding-3-small")
        deepStrictEqual(vectors, [
          [10, 11],
          [20, 21]
        ])
        deepStrictEqual(O.fromUndefinedOr(response.usage.inputTokens), O.some(7))
      })
    )
  })

  it.layer(languageFixture, { timeout: "5 seconds" })("language model over the HTTP double", (it) => {
    it.effect(
      "forwards an explicit language model and exposes its model metadata through the stubbed client boundary",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        AiError.AiError | Cause.NoSuchElementError | S.SchemaError,
        LanguageModel.LanguageModel | Model.ModelName | Model.ProviderName | RequestCapture
      > {
        const modelName = yield* Model.ModelName
        const providerName = yield* Model.ProviderName
        yield* LanguageModel.generateText({ prompt: "test" })
        const capture = yield* RequestCapture
        const request = yield* capture.last
        const body = yield* Effect.fromOption(bodyText(request.body)).pipe(
          Effect.flatMap(LanguageRequestBody.FromJson.decodeEffect)
        )

        strictEqual(request.method, "POST")
        strictEqual(request.url, "https://api.openai.com/v1/responses")
        strictEqual(body.model, "gpt-4.1-mini")
        strictEqual(modelName, "gpt-4.1-mini")
        strictEqual(providerName, "openai")
      })
    )
  })

  it.layer(malformedFixture, { timeout: "5 seconds" })("embedding model over a malformed answer", (it) => {
    it.effect(
      "retains malformed provider output as AiError",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        EmbeddingModel.EmbedManyResponse,
        EmbeddingModel.EmbeddingModel
      > {
        const error = yield* EmbeddingModel.EmbeddingModel.pipe(
          Effect.flatMap((model) => model.embedMany(["input"])),
          Effect.flip
        )

        assertInstanceOf(error.reason, AiError.InvalidResponseError)
      })
    )
  })

  it.layer(defaultMetadataFixture, { timeout: "5 seconds" })("live layers with no model set", (it) => {
    it.effect(
      "resolves default model ids when the model environment variables are absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ModelMetadata> {
        const metadata = yield* ModelMetadata

        strictEqual(metadata.languageModelName, OPENAI_DEFAULT_MODEL)
        strictEqual(metadata.embeddingModelName, OPENAI_DEFAULT_EMBEDDING_MODEL)
        strictEqual(metadata.dimensions, 2)
      })
    )
  })

  it.layer(overrideMetadataFixture, { timeout: "5 seconds" })("live layers with both models set", (it) => {
    it.effect(
      "resolves model id overrides from the language and embedding environment bindings",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ModelMetadata> {
        const metadata = yield* ModelMetadata

        strictEqual(metadata.languageModelName, "gpt-4.1-mini")
        strictEqual(metadata.embeddingModelName, "text-embedding-3-large")
        strictEqual(metadata.dimensions, 3)
      })
    )
  })

  it.layer(blankMetadataFixture, { timeout: "5 seconds" })("live layers with blank models set", (it) => {
    it.effect(
      "fails acquisition when the API key is missing and defaults blank model overrides",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Context.Context<OpenAiClient.OpenAiClient>,
        ModelMetadata | Scope.Scope
      > {
        const metadata = yield* ModelMetadata
        const missingKeyError = yield* Layer.build(OpenAiLive.pipe(Layer.provide(configFrom({})))).pipe(Effect.flip)

        assertInstanceOf(missingKeyError, Config.ConfigError)
        strictEqual(metadata.languageModelName, OPENAI_DEFAULT_MODEL)
        strictEqual(metadata.embeddingModelName, OPENAI_DEFAULT_EMBEDDING_MODEL)
      })
    )
  })
})

/** An embedding layer asked for zero dimensions, with a key and a blank model set. */
const zeroDimensionsLayer = makeOpenAiEmbeddingModelLive(0).pipe(
  Layer.provide(configFrom({ [OPENAI_API_KEY_ENV]: "fixture", [OPENAI_EMBEDDING_MODEL_ENV]: "" }))
)

describe("makeOpenAiEmbeddingModelLive boundary", () => {
  it.effect(
    "fails the Layer with a SchemaError instead of a defect when dimensions is not a positive integer",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Context.Context<Layer.Success<typeof zeroDimensionsLayer>>,
      Scope.Scope
    > {
      const failure = yield* Layer.build(zeroDimensionsLayer).pipe(Effect.flip)

      assertInstanceOf(failure, S.SchemaError)
      assertInclude(failure.message, "Expected a positive integer")
    })
  )
})
