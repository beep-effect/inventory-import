/**
 * Writing datasets, prompts, experiment records and annotations to Phoenix, and reading them back: the service and its
 * live layers.
 *
 * **Details**
 *
 * Every call goes through the Phoenix SDK, and every answer is read back through the driver's own models, so a value
 * the SDK hands back that the models refuse is a `ResponseDecoding` failure, never a silent cast. The API key is sent
 * only as the bearer header, and no failure carries a payload or a secret.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { PhoenixClient } from "@arizeai/phoenix-client"
import { createClient } from "@arizeai/phoenix-client"
import * as PhoenixDatasets from "@arizeai/phoenix-client/datasets"
import * as PhoenixExperiments from "@arizeai/phoenix-client/experiments"
import * as PhoenixPrompts from "@arizeai/phoenix-client/prompts"
import * as PhoenixSessions from "@arizeai/phoenix-client/sessions"
import * as PhoenixSpans from "@arizeai/phoenix-client/spans"
import * as PhoenixTraces from "@arizeai/phoenix-client/traces"
import type { Annotation as SdkAnnotation } from "@arizeai/phoenix-client/types/annotations"
import type {
  Example as SdkDatasetExample,
  DatasetSelector as SdkDatasetSelector
} from "@arizeai/phoenix-client/types/datasets"
import type {
  PromptSelector as SdkPromptSelector,
  PromptVersionData as SdkPromptVersionData
} from "@arizeai/phoenix-client/types/prompts"

import { PHOENIX_API_URL, PhoenixConfigInput } from "./Phoenix.config.ts"
import type { PhoenixOperation } from "./Phoenix.errors.ts"
import { PhoenixError } from "./Phoenix.errors.ts"
import type {
  PhoenixAnnotationInput,
  PhoenixAnnotatorKind,
  PhoenixDatasetAppendInput,
  PhoenixDatasetCreateInput,
  PhoenixDatasetExample,
  PhoenixExperimentCreateInput,
  PhoenixPromptCreateInput
} from "./PhoenixModels.schema.ts"
import {
  PhoenixAnnotationTargetKind,
  PhoenixAnnotationWriteResult,
  PhoenixDatasetAppendResult,
  PhoenixDatasetCreateResult,
  PhoenixDatasetExamplesResult,
  PhoenixDatasetInfoResult,
  PhoenixDatasetSelector,
  PhoenixDatasetSelectorKind,
  PhoenixDoctorResult,
  PhoenixExperimentInfoResult,
  PhoenixPromptModelProvider,
  PhoenixPromptReadResult,
  PhoenixPromptSelector,
  PhoenixPromptWriteResult
} from "./PhoenixModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the Phoenix service does: write and read datasets, prompts, experiment records and annotations, and check the
 * server.
 *
 * @category services
 */
export interface PhoenixShape {
  /** Write one annotation on a span, a session or a trace. */
  readonly addAnnotation: (input: PhoenixAnnotationInput) => Effect.Effect<PhoenixAnnotationWriteResult, PhoenixError>
  /** Add examples to a dataset that exists, making a new version of it. */
  readonly appendDatasetExamples: (
    input: PhoenixDatasetAppendInput
  ) => Effect.Effect<PhoenixDatasetAppendResult, PhoenixError>
  /** Create a dataset with its examples. */
  readonly createDataset: (input: PhoenixDatasetCreateInput) => Effect.Effect<PhoenixDatasetCreateResult, PhoenixError>
  /** Create an experiment record over a dataset, without running any model. */
  readonly createExperiment: (
    input: PhoenixExperimentCreateInput
  ) => Effect.Effect<PhoenixExperimentInfoResult, PhoenixError>
  /** Write a prompt version. */
  readonly createPrompt: (input: PhoenixPromptCreateInput) => Effect.Effect<PhoenixPromptWriteResult, PhoenixError>
  /** Check that the server answers, and read its version. */
  readonly doctor: Effect.Effect<PhoenixDoctorResult, PhoenixError>
  /** Read the examples of a dataset version. */
  readonly getDatasetExamples: (
    selector: PhoenixDatasetSelector
  ) => Effect.Effect<PhoenixDatasetExamplesResult, PhoenixError>
  /** Read what Phoenix holds about a dataset. */
  readonly getDatasetInfo: (selector: PhoenixDatasetSelector) => Effect.Effect<PhoenixDatasetInfoResult, PhoenixError>
  /** Read what Phoenix holds about an experiment record. */
  readonly getExperimentInfo: (experimentId: string) => Effect.Effect<PhoenixExperimentInfoResult, PhoenixError>
  /** Find a prompt version, if one matches the selector. */
  readonly getPrompt: (selector: PhoenixPromptSelector) => Effect.Effect<PhoenixPromptReadResult, PhoenixError>
}

/** The failure of a call Phoenix did not answer. */
const transport = (operation: PhoenixOperation) => (): PhoenixError =>
  PhoenixError.make({
    operation,
    reason: "Transport",
    message: `Phoenix did not complete the ${operation} call.`
  })

/** The failure of an answer the driver's models refuse. */
const unreadable = (operation: PhoenixOperation) => (): PhoenixError =>
  PhoenixError.make({
    operation,
    reason: "ResponseDecoding",
    message: `Phoenix answered the ${operation} call with a value the driver could not read.`
  })

/** One optional key of an SDK input: present with the value when there is one, absent when there is none. */
const optionalKey =
  <K extends string>(key: K) =>
  <V>(value: O.Option<V>): Partial<Record<K, V>> =>
    O.match(value, {
      onNone: (): Partial<Record<K, V>> => ({}),
      onSome: (present): Partial<Record<K, V>> => R.singleton(key, present)
    })

/** A split assignment as the SDK takes it: one split, or a list of them. */
const splitsToSdk = (splits: string | ReadonlyArray<string>): string | Array<string> =>
  P.isString(splits) ? splits : A.fromIterable(splits)

/** A dataset selector as the SDK takes it. */
const datasetSelectorToSdk = (selector: PhoenixDatasetSelector): SdkDatasetSelector => ({
  ...PhoenixDatasetSelectorKind.match(selector.kind, {
    DatasetId: () => ({ datasetId: selector.value }),
    DatasetName: () => ({ datasetName: selector.value })
  }),
  ...selector.splits.pipe(O.map(A.fromIterable), optionalKey("splits")),
  ...optionalKey("versionId")(selector.versionId)
})

/** A dataset example as the SDK takes it. */
const datasetExampleToSdk = (example: PhoenixDatasetExample): SdkDatasetExample => ({
  input: example.input,
  ...optionalKey("id")(example.id),
  ...optionalKey("metadata")(example.metadata),
  ...optionalKey("output")(example.output),
  ...optionalKey("spanId")(example.spanId),
  ...example.splits.pipe(O.map(splitsToSdk), optionalKey("splits"))
})

/** A prompt selector as the SDK takes it. */
const promptSelectorToSdk = (selector: PhoenixPromptSelector): SdkPromptSelector =>
  PhoenixPromptSelector.match(selector, {
    PromptId: (byId): SdkPromptSelector => ({ promptId: byId.promptId }),
    VersionId: (byVersion): SdkPromptSelector => ({ versionId: byVersion.versionId }),
    Name: (byName): SdkPromptSelector =>
      O.match(byName.tag, {
        onNone: (): SdkPromptSelector => ({ name: byName.name }),
        onSome: (tag): SdkPromptSelector => ({ name: byName.name, tag })
      })
  })

/** The fields an annotation carries whatever it is written on. */
const annotationToSdk = (
  input: PhoenixAnnotationInput
): SdkAnnotation & { readonly annotatorKind: PhoenixAnnotatorKind } => ({
  name: input.name,
  annotatorKind: input.annotatorKind,
  metadata: input.metadata,
  ...optionalKey("explanation")(input.explanation),
  ...optionalKey("identifier")(input.identifier),
  ...optionalKey("label")(input.label),
  ...optionalKey("score")(input.score)
})

/** A prompt version as the SDK writes it, for the provider the input names. */
const promptVersionToSdk = (input: PhoenixPromptCreateInput): SdkPromptVersionData => {
  const base = {
    modelName: input.modelName,
    template: A.map(input.template, (message) => ({ role: message.role, content: message.content })),
    templateFormat: input.templateFormat,
    ...optionalKey("description")(input.versionDescription)
  }
  return PhoenixPromptModelProvider.match(input.modelProvider, {
    OPENAI: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.OPENAI }),
    AZURE_OPENAI: () =>
      PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.AZURE_OPENAI }),
    GOOGLE: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.GOOGLE }),
    DEEPSEEK: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.DEEPSEEK }),
    XAI: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.XAI }),
    OLLAMA: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.OLLAMA }),
    AWS: () => PhoenixPrompts.promptVersion({ ...base, modelProvider: PhoenixPromptModelProvider.Enum.AWS })
  })
}

/** An experiment record as the SDK reports it, in the fields the driver reads. */
interface SdkExperimentInfo {
  readonly id: string
  readonly datasetId: string
  readonly datasetVersionId: string
  readonly projectName: string | null
  readonly metadata: { readonly [key: string]: unknown }
  readonly repetitions: number
  readonly exampleCount: number
  readonly successfulRunCount: number
  readonly failedRunCount: number
  readonly missingRunCount: number
}

/** An experiment record read through the driver's model. */
const readExperimentInfo =
  (operation: PhoenixOperation) =>
  (experiment: SdkExperimentInfo): Effect.Effect<PhoenixExperimentInfoResult, PhoenixError> =>
    PhoenixExperimentInfoResult.decodeUnknownEffect({
      experimentId: experiment.id,
      datasetId: experiment.datasetId,
      datasetVersionId: experiment.datasetVersionId,
      projectName: experiment.projectName,
      metadata: experiment.metadata,
      repetitions: experiment.repetitions,
      exampleCount: experiment.exampleCount,
      successfulRunCount: experiment.successfulRunCount,
      failedRunCount: experiment.failedRunCount,
      missingRunCount: experiment.missingRunCount
    }).pipe(Effect.mapError(unreadable(operation)))

/** The headers every SDK request carries: the configured ones, and the bearer header when there is a key. */
const clientHeaders = (config: PhoenixConfigInput): { readonly [key: string]: string } => ({
  ...config.headers,
  ...O.match(config.apiKey, {
    onNone: () => ({}),
    onSome: (apiKey) => ({ Authorization: Str.concat("Bearer ", Redacted.value(apiKey)) })
  })
})

/** The SDK client for a configuration, reading nothing from the environment. */
const makeClient = (config: PhoenixConfigInput): PhoenixClient =>
  createClient({
    getEnvironmentOptions: () => ({}),
    options: { baseUrl: config.baseUrl, headers: clientHeaders(config) }
  })

/** The service over one SDK client, built once for every layer. */
const service = (config: PhoenixConfigInput): PhoenixShape => {
  const client = makeClient(config)

  const addAnnotation: PhoenixShape["addAnnotation"] = Effect.fn("Phoenix.addAnnotation")(
    function* (input): Effect.fn.Return<PhoenixAnnotationWriteResult, PhoenixError> {
      const annotation = annotationToSdk(input)
      const written = yield* Effect.tryPromise({
        try: () =>
          PhoenixAnnotationTargetKind.match(input.targetKind, {
            Span: () =>
              PhoenixSpans.addSpanAnnotation({
                client,
                sync: input.sync,
                spanAnnotation: { ...annotation, spanId: input.targetId }
              }),
            Session: () =>
              PhoenixSessions.addSessionAnnotation({
                client,
                sync: input.sync,
                sessionAnnotation: { ...annotation, sessionId: input.targetId }
              }),
            Trace: () =>
              PhoenixTraces.addTraceAnnotation({
                client,
                sync: input.sync,
                traceAnnotation: { ...annotation, traceId: input.targetId }
              })
          }),
        catch: transport("AddAnnotation")
      })
      return yield* PhoenixAnnotationWriteResult.makeEffect({
        annotationId: O.map(O.fromNullishOr(written), (stored) => stored.id),
        name: input.name,
        targetKind: input.targetKind,
        targetId: input.targetId
      }).pipe(Effect.mapError(unreadable("AddAnnotation")))
    }
  )

  const appendDatasetExamples: PhoenixShape["appendDatasetExamples"] = Effect.fn("Phoenix.appendDatasetExamples")(
    function* (input): Effect.fn.Return<PhoenixDatasetAppendResult, PhoenixError> {
      const appended = yield* Effect.tryPromise({
        try: () =>
          PhoenixDatasets.appendDatasetExamples({
            client,
            dataset: datasetSelectorToSdk(PhoenixDatasetSelector.make(input.dataset)),
            examples: A.map(input.examples, datasetExampleToSdk)
          }),
        catch: transport("AppendDatasetExamples")
      })
      return yield* PhoenixDatasetAppendResult.decodeUnknownEffect(appended).pipe(
        Effect.mapError(unreadable("AppendDatasetExamples"))
      )
    }
  )

  const createDataset: PhoenixShape["createDataset"] = Effect.fn("Phoenix.createDataset")(
    function* (input): Effect.fn.Return<PhoenixDatasetCreateResult, PhoenixError> {
      const created = yield* Effect.tryPromise({
        try: () =>
          PhoenixDatasets.createDataset({
            client,
            name: input.name,
            description: input.description,
            examples: A.map(input.examples, datasetExampleToSdk)
          }),
        catch: transport("CreateDataset")
      })
      return yield* PhoenixDatasetCreateResult.decodeUnknownEffect(created).pipe(
        Effect.mapError(unreadable("CreateDataset"))
      )
    }
  )

  const createExperiment: PhoenixShape["createExperiment"] = Effect.fn("Phoenix.createExperiment")(
    function* (input): Effect.fn.Return<PhoenixExperimentInfoResult, PhoenixError> {
      const created = yield* Effect.tryPromise({
        try: () =>
          PhoenixExperiments.createExperiment({
            client,
            datasetId: input.datasetId,
            experimentMetadata: input.experimentMetadata,
            repetitions: input.repetitions,
            ...optionalKey("datasetVersionId")(input.datasetVersionId),
            ...optionalKey("experimentDescription")(input.experimentDescription),
            ...optionalKey("experimentName")(input.experimentName),
            ...input.splits.pipe(O.map(A.fromIterable), optionalKey("splits"))
          }),
        catch: transport("CreateExperiment")
      })
      return yield* readExperimentInfo("CreateExperiment")(created)
    }
  )

  const createPrompt: PhoenixShape["createPrompt"] = Effect.fn("Phoenix.createPrompt")(
    function* (input): Effect.fn.Return<PhoenixPromptWriteResult, PhoenixError> {
      const written = yield* Effect.tryPromise({
        try: () =>
          PhoenixPrompts.createPrompt({
            client,
            name: input.name,
            metadata: input.metadata,
            version: promptVersionToSdk(input),
            ...optionalKey("description")(input.description)
          }),
        catch: transport("CreatePrompt")
      })
      return yield* PhoenixPromptWriteResult.decodeUnknownEffect({
        name: input.name,
        promptVersionId: written.id
      }).pipe(Effect.mapError(unreadable("CreatePrompt")))
    }
  )

  const doctor: PhoenixShape["doctor"] = Effect.tryPromise({
    try: () => client.getServerVersion(),
    catch: transport("Doctor")
  }).pipe(
    Effect.flatMap((version) =>
      PhoenixDoctorResult.makeEffect({
        baseUrl: config.baseUrl,
        message: "Phoenix is reachable.",
        status: "Passed",
        version: O.some(
          A.join(
            A.map(version, (part) => `${part}`),
            "."
          )
        )
      }).pipe(Effect.mapError(unreadable("Doctor")))
    ),
    Effect.withSpan("Phoenix.doctor")
  )

  const getDatasetExamples: PhoenixShape["getDatasetExamples"] = Effect.fn("Phoenix.getDatasetExamples")(
    function* (selector): Effect.fn.Return<PhoenixDatasetExamplesResult, PhoenixError> {
      const examples = yield* Effect.tryPromise({
        try: () => PhoenixDatasets.getDatasetExamples({ client, dataset: datasetSelectorToSdk(selector) }),
        catch: transport("GetDatasetExamples")
      })
      return yield* PhoenixDatasetExamplesResult.decodeUnknownEffect(examples).pipe(
        Effect.mapError(unreadable("GetDatasetExamples"))
      )
    }
  )

  const getDatasetInfo: PhoenixShape["getDatasetInfo"] = Effect.fn("Phoenix.getDatasetInfo")(
    function* (selector): Effect.fn.Return<PhoenixDatasetInfoResult, PhoenixError> {
      const info = yield* Effect.tryPromise({
        try: () => PhoenixDatasets.getDatasetInfo({ client, dataset: datasetSelectorToSdk(selector) }),
        catch: transport("GetDatasetInfo")
      })
      return yield* PhoenixDatasetInfoResult.decodeUnknownEffect({
        datasetId: info.id,
        name: info.name,
        description: info.description,
        metadata: info.metadata
      }).pipe(Effect.mapError(unreadable("GetDatasetInfo")))
    }
  )

  const getExperimentInfo: PhoenixShape["getExperimentInfo"] = Effect.fn("Phoenix.getExperimentInfo")(
    function* (experimentId): Effect.fn.Return<PhoenixExperimentInfoResult, PhoenixError> {
      const experiment = yield* Effect.tryPromise({
        try: () => PhoenixExperiments.getExperimentInfo({ client, experimentId }),
        catch: transport("GetExperimentInfo")
      })
      return yield* readExperimentInfo("GetExperimentInfo")(experiment)
    }
  )

  const getPrompt: PhoenixShape["getPrompt"] = Effect.fn("Phoenix.getPrompt")(function* (selector): Effect.fn.Return<
    PhoenixPromptReadResult,
    PhoenixError
  > {
    const found = yield* Effect.tryPromise({
      try: () => PhoenixPrompts.getPrompt({ client, prompt: promptSelectorToSdk(selector) }),
      catch: transport("GetPrompt")
    })
    return yield* PhoenixPromptReadResult.makeEffect({
      promptVersionId: O.map(O.fromNullishOr(found), (version) => version.id)
    }).pipe(Effect.mapError(unreadable("GetPrompt")))
  })

  return {
    addAnnotation,
    appendDatasetExamples,
    createDataset,
    createExperiment,
    createPrompt,
    doctor,
    getDatasetExamples,
    getDatasetInfo,
    getExperimentInfo,
    getPrompt
  }
}

/** The failure of a live layer whose settings could not be read. */
const configError = PhoenixError.make({
  operation: "Init",
  reason: "Config",
  message: "The Phoenix settings could not be read or are not valid."
})

/** The live layer's configuration, read from the environment, its origin defaulting to a local Phoenix. */
const configuredLayer = Effect.fnUntraced(
  function* (): Effect.fn.Return<Layer.Layer<Phoenix>, Config.ConfigError | S.SchemaError> {
    const apiKey = yield* Config.option(Config.String("PHOENIX_API_KEY"))
    const baseUrl = yield* Config.String("PHOENIX_HOST").pipe(Config.withDefault(PHOENIX_API_URL))
    const config = yield* PhoenixConfigInput.decodeEffect({
      baseUrl,
      ...O.match(apiKey, { onNone: () => ({}), onSome: (value) => ({ apiKey: value }) })
    })
    return Phoenix.makeLayer(config)
  },
  Effect.mapError(() => configError)
)

/** A member of a test double that no override stubbed: it dies naming itself. */
const notStubbed = (member: keyof PhoenixShape): Effect.Effect<never> =>
  Effect.die(
    PhoenixError.make({
      operation: "Init",
      reason: "Config",
      message: `Phoenix.makeTest: ${member} was used but not stubbed; pass a ${member} override.`
    })
  )

/** A test double of the service: every member dies until an override stubs it. */
const makeTest = (overrides: Partial<PhoenixShape>): PhoenixShape => {
  const given: PhoenixShape = {
    addAnnotation: () => notStubbed("addAnnotation"),
    appendDatasetExamples: () => notStubbed("appendDatasetExamples"),
    createDataset: () => notStubbed("createDataset"),
    createExperiment: () => notStubbed("createExperiment"),
    createPrompt: () => notStubbed("createPrompt"),
    doctor: notStubbed("doctor"),
    getDatasetExamples: () => notStubbed("getDatasetExamples"),
    getDatasetInfo: () => notStubbed("getDatasetInfo"),
    getExperimentInfo: () => notStubbed("getExperimentInfo"),
    getPrompt: () => notStubbed("getPrompt"),
    ...overrides
  }
  const addAnnotation: PhoenixShape["addAnnotation"] = given.addAnnotation
  const appendDatasetExamples: PhoenixShape["appendDatasetExamples"] = given.appendDatasetExamples
  const createDataset: PhoenixShape["createDataset"] = given.createDataset
  const createExperiment: PhoenixShape["createExperiment"] = given.createExperiment
  const createPrompt: PhoenixShape["createPrompt"] = given.createPrompt
  const doctor: PhoenixShape["doctor"] = given.doctor
  const getDatasetExamples: PhoenixShape["getDatasetExamples"] = given.getDatasetExamples
  const getDatasetInfo: PhoenixShape["getDatasetInfo"] = given.getDatasetInfo
  const getExperimentInfo: PhoenixShape["getExperimentInfo"] = given.getExperimentInfo
  const getPrompt: PhoenixShape["getPrompt"] = given.getPrompt
  return {
    addAnnotation,
    appendDatasetExamples,
    createDataset,
    createExperiment,
    createPrompt,
    doctor,
    getDatasetExamples,
    getDatasetInfo,
    getExperimentInfo,
    getPrompt
  }
}

/**
 * Writes datasets, prompts, experiment records and annotations to Phoenix, and reads them back.
 *
 * **Details**
 *
 * Every failure is a `PhoenixError` naming the operation and why it failed. Use `layer` in a program, `makeLayer` when
 * the caller holds the configuration, and `layerTest` in a test.
 *
 * @category services
 */
export class Phoenix extends Context.Service<Phoenix, PhoenixShape>()($I.id("Phoenix")) {
  /**
   * The live service with a configuration the caller holds.
   *
   * **Example** (A layer from a held configuration)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import { Phoenix } from "@beep/phoenix/Phoenix"
   * import { PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
   *
   * Layer.isLayer(Phoenix.makeLayer(PhoenixConfigInput.make({})))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (config: PhoenixConfigInput): Layer.Layer<Phoenix> =>
    Layer.effect(
      Phoenix,
      Effect.sync(() => service(config))
    )

  /**
   * The live service, its key read from `PHOENIX_API_KEY` and its origin from `PHOENIX_HOST`.
   *
   * **Details**
   *
   * The origin is a local Phoenix when `PHOENIX_HOST` is not set. The layer fails with a `Config` error when a
   * setting cannot be read or is not valid.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Phoenix, PhoenixError> = Layer.unwrap(configuredLayer())

  /**
   * A test double of the service: every member dies until an override stubs it.
   *
   * **Example** (Stub one member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Phoenix } from "@beep/phoenix/Phoenix"
   *
   * const double = Phoenix.makeTest({ getExperimentInfo: () => Effect.never })
   * Effect.isEffect(double.getExperimentInfo("experiment-id"))
   * // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = makeTest

  /**
   * The layer of a test double: every member dies until an override stubs it.
   *
   * **Example** (Provide a stubbed service)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import { Phoenix } from "@beep/phoenix/Phoenix"
   *
   * Layer.isLayer(Phoenix.layerTest({ getExperimentInfo: () => Effect.never }))
   * // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides: Partial<PhoenixShape>): Layer.Layer<Phoenix> =>
    Layer.effect(
      Phoenix,
      Effect.sync(() => makeTest(overrides))
    )
}
