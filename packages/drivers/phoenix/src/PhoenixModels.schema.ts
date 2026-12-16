/**
 * What the Phoenix driver writes and reads: datasets and their examples, prompts, experiment records and annotations,
 * each as the driver's own model rather than the SDK's.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/** A count of experiment runs or examples: a whole number, nought or more. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** A number of experiment repetitions: a whole number, one or more. */
const Repetitions = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** A record of free-form values, as Phoenix keeps inputs, outputs and metadata. */
const Payload = S.Record(S.String, S.Unknown)

const emptyPayload = Effect.succeed({})

/**
 * The health a doctor check reports.
 *
 * @see {@link PhoenixDoctorStatus.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixDoctorStatus = LiteralKit(["Passed", "Unavailable"]).pipe(
  $I.annotate("PhoenixDoctorStatus", { description: "The health a doctor check reports." })
)

export type PhoenixDoctorStatus = typeof PhoenixDoctorStatus.Type

export declare namespace PhoenixDoctorStatus {
  /**
   * Encoded string literal for {@link PhoenixDoctorStatus}.
   *
   * @see {@link PhoenixDoctorStatus} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Passed" | "Unavailable"
}

/**
 * How a dataset is named in a selector: by its id or by its name.
 *
 * @see {@link PhoenixDatasetSelectorKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixDatasetSelectorKind = LiteralKit(["DatasetId", "DatasetName"]).pipe(
  $I.annotate("PhoenixDatasetSelectorKind", {
    description: "How a dataset is named in a selector: by its id or by its name."
  })
)

export type PhoenixDatasetSelectorKind = typeof PhoenixDatasetSelectorKind.Type

export declare namespace PhoenixDatasetSelectorKind {
  /**
   * Encoded string literal for {@link PhoenixDatasetSelectorKind}.
   *
   * @see {@link PhoenixDatasetSelectorKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "DatasetId" | "DatasetName"
}

/**
 * What an annotation is written on: a span, a session or a trace.
 *
 * @see {@link PhoenixAnnotationTargetKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixAnnotationTargetKind = LiteralKit(["Span", "Session", "Trace"]).pipe(
  $I.annotate("PhoenixAnnotationTargetKind", {
    description: "What an annotation is written on: a span, a session or a trace."
  })
)

export type PhoenixAnnotationTargetKind = typeof PhoenixAnnotationTargetKind.Type

export declare namespace PhoenixAnnotationTargetKind {
  /**
   * Encoded string literal for {@link PhoenixAnnotationTargetKind}.
   *
   * @see {@link PhoenixAnnotationTargetKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Span" | "Session" | "Trace"
}

/**
 * Who wrote an annotation, in Phoenix's own words.
 *
 * @see {@link PhoenixAnnotatorKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Phoenix's API names its annotator kinds in upper case
export const PhoenixAnnotatorKind = LiteralKit(["CODE", "HUMAN", "LLM"]).pipe(
  $I.annotate("PhoenixAnnotatorKind", { description: "Who wrote an annotation, in Phoenix's own words." })
)

export type PhoenixAnnotatorKind = typeof PhoenixAnnotatorKind.Type

export declare namespace PhoenixAnnotatorKind {
  /**
   * Encoded string literal for {@link PhoenixAnnotatorKind}.
   *
   * @see {@link PhoenixAnnotatorKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "CODE" | "HUMAN" | "LLM"
}

/**
 * The value an annotation records: a flag, a number or a word.
 *
 * @see {@link PhoenixAnnotationValue.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixAnnotationValue = S.Union([S.Boolean, S.Finite, S.String]).pipe(
  $I.annotate("PhoenixAnnotationValue", { description: "The value an annotation records: a flag, a number or a word." })
)

export type PhoenixAnnotationValue = typeof PhoenixAnnotationValue.Type

export declare namespace PhoenixAnnotationValue {
  /**
   * Encoded value for {@link PhoenixAnnotationValue}.
   *
   * @see {@link PhoenixAnnotationValue} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = boolean | number | string
}

/**
 * The role of one message in a prompt's chat template, in Phoenix's own words.
 *
 * @see {@link PhoenixPromptChatRole.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Phoenix's prompt API names its chat roles in lower case
export const PhoenixPromptChatRole = LiteralKit([
  "ai",
  "assistant",
  "developer",
  "model",
  "system",
  "tool",
  "user"
]).pipe(
  $I.annotate("PhoenixPromptChatRole", {
    description: "The role of one message in a prompt's chat template, in Phoenix's own words."
  })
)

export type PhoenixPromptChatRole = typeof PhoenixPromptChatRole.Type

export declare namespace PhoenixPromptChatRole {
  /**
   * Encoded string literal for {@link PhoenixPromptChatRole}.
   *
   * @see {@link PhoenixPromptChatRole} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ai" | "assistant" | "developer" | "model" | "system" | "tool" | "user"
}

/**
 * How a prompt's template marks its variables, in Phoenix's own words.
 *
 * @see {@link PhoenixPromptTemplateFormat.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Phoenix's prompt API names its template formats in upper case
export const PhoenixPromptTemplateFormat = LiteralKit(["F_STRING", "MUSTACHE"]).pipe(
  $I.annotate("PhoenixPromptTemplateFormat", {
    description: "How a prompt's template marks its variables, in Phoenix's own words."
  })
)

export type PhoenixPromptTemplateFormat = typeof PhoenixPromptTemplateFormat.Type

export declare namespace PhoenixPromptTemplateFormat {
  /**
   * Encoded string literal for {@link PhoenixPromptTemplateFormat}.
   *
   * @see {@link PhoenixPromptTemplateFormat} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "F_STRING" | "MUSTACHE"
}

/**
 * The model provider a prompt version runs on, in Phoenix's own words.
 *
 * @see {@link PhoenixPromptModelProvider.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Phoenix's prompt API names its model providers in upper case
export const PhoenixPromptModelProvider = LiteralKit([
  "OPENAI",
  "AZURE_OPENAI",
  "GOOGLE",
  "DEEPSEEK",
  "XAI",
  "OLLAMA",
  "AWS"
]).pipe(
  $I.annotate("PhoenixPromptModelProvider", {
    description: "The model provider a prompt version runs on, in Phoenix's own words."
  })
)

export type PhoenixPromptModelProvider = typeof PhoenixPromptModelProvider.Type

export declare namespace PhoenixPromptModelProvider {
  /**
   * Encoded string literal for {@link PhoenixPromptModelProvider}.
   *
   * @see {@link PhoenixPromptModelProvider} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "OPENAI" | "AZURE_OPENAI" | "GOOGLE" | "DEEPSEEK" | "XAI" | "OLLAMA" | "AWS"
}

/**
 * What a doctor check found: the server it reached, its health and its version.
 *
 * @see {@link PhoenixDoctorResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDoctorResult extends S.Opaque<PhoenixDoctorResult, { readonly brand: unique symbol }>()(
  S.Struct({
    baseUrl: S.String.pipe(S.annotateKey({ description: "The Phoenix origin the check reached" })),
    message: S.String.pipe(S.annotateKey({ description: "What the check found, in words that hold no secret" })),
    status: PhoenixDoctorStatus.pipe(S.annotateKey({ description: "The server's health" })),
    version: S.String.pipe(
      S.annotateKey({ description: "The server's version, when it reports one" }),
      S.OptionFromNullOr
    )
  }).pipe(
    $I.annotate("PhoenixDoctorResult", {
      description: "What a doctor check found: the server it reached, its health and its version."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixDoctorResult {
  /**
   * Encoded representation of {@link PhoenixDoctorResult}.
   *
   * @see {@link PhoenixDoctorResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly baseUrl: string
    readonly message: string
    readonly status: PhoenixDoctorStatus.Encoded
    readonly version: string | null
  }
}

/**
 * A dataset named by its id or its name, and the splits and version to read.
 *
 * **Example** (Naming a dataset by its name)
 *
 * ```ts
 * import { PhoenixDatasetSelector } from "@beep/phoenix/PhoenixModels"
 *
 * PhoenixDatasetSelector.make({ kind: "DatasetName", value: "agent-loop-health-v1" }).value
 * // => "agent-loop-health-v1"
 * ```
 *
 * @see {@link PhoenixDatasetSelector.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetSelector extends S.Opaque<PhoenixDatasetSelector, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: PhoenixDatasetSelectorKind.pipe(
      S.annotateKey({ description: "Whether `value` is the dataset's id or name" })
    ),
    value: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset's id or name" })),
    splits: S.Array(S.String).pipe(
      S.annotateKey({ description: "The splits to read, when only some are wanted" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    versionId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The dataset version to read, when not the latest" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PhoenixDatasetSelector", {
      description: "A dataset named by its id or its name, and the splits and version to read."
    })
  )
) {}

export declare namespace PhoenixDatasetSelector {
  /**
   * Encoded representation of {@link PhoenixDatasetSelector}.
   *
   * @see {@link PhoenixDatasetSelector} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: PhoenixDatasetSelectorKind.Encoded
    readonly value: string
    readonly splits?: ReadonlyArray<string>
    readonly versionId?: string
  }
}

/**
 * One example of a dataset: its input, and the output, metadata, span and splits recorded with it.
 *
 * @see {@link PhoenixDatasetExample.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetExample extends S.Opaque<PhoenixDatasetExample, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Phoenix's id of the example, once it is stored" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    input: Payload.pipe(S.annotateKey({ description: "The example's input" })),
    metadata: Payload.pipe(
      S.annotateKey({ description: "The example's metadata, when it has any" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    output: Payload.pipe(
      S.annotateKey({ description: "The example's expected output, when it has one" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    spanId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The span the example was taken from, when it was taken from one" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    splits: S.Union([S.String, S.Array(S.String)]).pipe(
      S.annotateKey({ description: "The split or splits the example belongs to, when it is assigned" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PhoenixDatasetExample", {
      description: "One example of a dataset: its input, and the output, metadata, span and splits recorded with it."
    })
  )
) {}

export declare namespace PhoenixDatasetExample {
  /**
   * Encoded representation of {@link PhoenixDatasetExample}.
   *
   * @see {@link PhoenixDatasetExample} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly id?: string
    readonly input: { readonly [key: string]: unknown }
    readonly metadata?: { readonly [key: string]: unknown } | null | undefined
    readonly output?: { readonly [key: string]: unknown } | null | undefined
    readonly spanId?: string | null | undefined
    readonly splits?: string | ReadonlyArray<string> | null | undefined
  }
}

/**
 * A dataset to create, or to replace when one of the same name exists.
 *
 * @see {@link PhoenixDatasetCreateInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetCreateInput extends S.Opaque<PhoenixDatasetCreateInput, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset's name" })),
    description: S.String.pipe(S.annotateKey({ description: "What the dataset holds, for a person" })),
    examples: S.Array(PhoenixDatasetExample).pipe(S.annotateKey({ description: "The examples written into it" }))
  }).pipe(
    $I.annotate("PhoenixDatasetCreateInput", {
      description: "A dataset to create, or to replace when one of the same name exists."
    })
  )
) {}

export declare namespace PhoenixDatasetCreateInput {
  /**
   * Encoded representation of {@link PhoenixDatasetCreateInput}.
   *
   * @see {@link PhoenixDatasetCreateInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly description: string
    readonly examples: ReadonlyArray<PhoenixDatasetExample.Encoded>
  }
}

/**
 * The dataset a create wrote.
 *
 * @see {@link PhoenixDatasetCreateResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetCreateResult extends S.Opaque<
  PhoenixDatasetCreateResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    datasetId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the dataset" }))
  }).pipe($I.annotate("PhoenixDatasetCreateResult", { description: "The dataset a create wrote." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixDatasetCreateResult {
  /**
   * Encoded representation of {@link PhoenixDatasetCreateResult}.
   *
   * @see {@link PhoenixDatasetCreateResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly datasetId: string
  }
}

/**
 * Examples to add to a dataset that exists.
 *
 * @see {@link PhoenixDatasetAppendInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetAppendInput extends S.Opaque<PhoenixDatasetAppendInput, { readonly brand: unique symbol }>()(
  S.Struct({
    dataset: PhoenixDatasetSelector.pipe(S.annotateKey({ description: "The dataset the examples are added to" })),
    examples: S.Array(PhoenixDatasetExample).pipe(S.annotateKey({ description: "The examples added" }))
  }).pipe($I.annotate("PhoenixDatasetAppendInput", { description: "Examples to add to a dataset that exists." }))
) {}

export declare namespace PhoenixDatasetAppendInput {
  /**
   * Encoded representation of {@link PhoenixDatasetAppendInput}.
   *
   * @see {@link PhoenixDatasetAppendInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dataset: PhoenixDatasetSelector.Encoded
    readonly examples: ReadonlyArray<PhoenixDatasetExample.Encoded>
  }
}

/**
 * The dataset an append wrote to, and the version it made.
 *
 * @see {@link PhoenixDatasetAppendResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetAppendResult extends S.Opaque<
  PhoenixDatasetAppendResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    datasetId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the dataset" })),
    versionId: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset version the append made" }))
  }).pipe(
    $I.annotate("PhoenixDatasetAppendResult", {
      description: "The dataset an append wrote to, and the version it made."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixDatasetAppendResult {
  /**
   * Encoded representation of {@link PhoenixDatasetAppendResult}.
   *
   * @see {@link PhoenixDatasetAppendResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly datasetId: string
    readonly versionId: string
  }
}

/**
 * What Phoenix holds about a dataset: its id, name, description and metadata.
 *
 * @see {@link PhoenixDatasetInfoResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetInfoResult extends S.Opaque<PhoenixDatasetInfoResult, { readonly brand: unique symbol }>()(
  S.Struct({
    datasetId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the dataset" })),
    name: S.String.pipe(S.annotateKey({ description: "The dataset's name" })),
    description: S.String.pipe(
      S.annotateKey({ description: "What the dataset holds, when it has a description" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    metadata: Payload.pipe(
      S.annotateKey({ description: "The dataset's metadata, when it has any" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PhoenixDatasetInfoResult", {
      description: "What Phoenix holds about a dataset: its id, name, description and metadata."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixDatasetInfoResult {
  /**
   * Encoded representation of {@link PhoenixDatasetInfoResult}.
   *
   * @see {@link PhoenixDatasetInfoResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly datasetId: string
    readonly name: string
    readonly description?: string | null | undefined
    readonly metadata?: { readonly [key: string]: unknown } | null | undefined
  }
}

/**
 * The examples of one dataset version.
 *
 * @see {@link PhoenixDatasetExamplesResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixDatasetExamplesResult extends S.Opaque<
  PhoenixDatasetExamplesResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    versionId: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset version read" })),
    examples: S.Array(PhoenixDatasetExample).pipe(S.annotateKey({ description: "The version's examples" }))
  }).pipe($I.annotate("PhoenixDatasetExamplesResult", { description: "The examples of one dataset version." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixDatasetExamplesResult {
  /**
   * Encoded representation of {@link PhoenixDatasetExamplesResult}.
   *
   * @see {@link PhoenixDatasetExamplesResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly versionId: string
    readonly examples: ReadonlyArray<PhoenixDatasetExample.Encoded>
  }
}

/**
 * One message of a prompt's chat template.
 *
 * @see {@link PhoenixPromptChatMessage.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptChatMessage extends S.Opaque<PhoenixPromptChatMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    role: PhoenixPromptChatRole.pipe(S.annotateKey({ description: "Who says the message" })),
    content: S.String.pipe(S.annotateKey({ description: "The message's text, its variables marked by the format" }))
  }).pipe($I.annotate("PhoenixPromptChatMessage", { description: "One message of a prompt's chat template." }))
) {}

export declare namespace PhoenixPromptChatMessage {
  /**
   * Encoded representation of {@link PhoenixPromptChatMessage}.
   *
   * @see {@link PhoenixPromptChatMessage} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly role: PhoenixPromptChatRole.Encoded
    readonly content: string
  }
}

const modelProviderDefault = Effect.succeed(PhoenixPromptModelProvider.Enum.OPENAI)
const templateFormatDefault = Effect.succeed(PhoenixPromptTemplateFormat.Enum.MUSTACHE)

/**
 * A prompt version to write: its name, chat template, model and format.
 *
 * **Details**
 *
 * The model provider is OpenAI and the format Mustache unless set.
 *
 * @see {@link PhoenixPromptCreateInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptCreateInput extends S.Opaque<PhoenixPromptCreateInput, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The prompt's name" })),
    description: S.String.pipe(
      S.annotateKey({ description: "What the prompt is for, when it is described" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    versionDescription: S.String.pipe(
      S.annotateKey({ description: "What this version changes, when it is described" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    metadata: Payload.pipe(
      S.annotateKey({ description: "The prompt's metadata" }),
      S.withConstructorDefault(emptyPayload),
      S.withDecodingDefaultTypeKey(emptyPayload)
    ),
    modelName: S.NonEmptyString.pipe(S.annotateKey({ description: "The provider's name for the model" })),
    modelProvider: PhoenixPromptModelProvider.pipe(
      S.annotateKey({ description: "The provider the model runs on" }),
      S.withConstructorDefault(modelProviderDefault),
      S.withDecodingDefaultTypeKey(modelProviderDefault)
    ),
    template: S.Array(PhoenixPromptChatMessage).pipe(S.annotateKey({ description: "The chat template's messages" })),
    templateFormat: PhoenixPromptTemplateFormat.pipe(
      S.annotateKey({ description: "How the template marks its variables" }),
      S.withConstructorDefault(templateFormatDefault),
      S.withDecodingDefaultTypeKey(templateFormatDefault)
    )
  }).pipe(
    $I.annotate("PhoenixPromptCreateInput", {
      description: "A prompt version to write: its name, chat template, model and format."
    })
  )
) {}

export declare namespace PhoenixPromptCreateInput {
  /**
   * Encoded representation of {@link PhoenixPromptCreateInput}.
   *
   * @see {@link PhoenixPromptCreateInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly description?: string
    readonly versionDescription?: string
    readonly metadata?: { readonly [key: string]: unknown }
    readonly modelName: string
    readonly modelProvider?: PhoenixPromptModelProvider.Encoded
    readonly template: ReadonlyArray<PhoenixPromptChatMessage.Encoded>
    readonly templateFormat?: PhoenixPromptTemplateFormat.Encoded
  }
}

/**
 * The prompt version a write made.
 *
 * @see {@link PhoenixPromptWriteResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptWriteResult extends S.Opaque<PhoenixPromptWriteResult, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The prompt's name" })),
    promptVersionId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the version written" }))
  }).pipe($I.annotate("PhoenixPromptWriteResult", { description: "The prompt version a write made." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixPromptWriteResult {
  /**
   * Encoded representation of {@link PhoenixPromptWriteResult}.
   *
   * @see {@link PhoenixPromptWriteResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly promptVersionId: string
  }
}

/**
 * How a prompt is found: by its id, by a version's id, or by its name and an optional tag.
 *
 * @see {@link PhoenixPromptSelectorKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixPromptSelectorKind = LiteralKit(["PromptId", "VersionId", "Name"]).pipe(
  $I.annotate("PhoenixPromptSelectorKind", {
    description: "How a prompt is found: by its id, by a version's id, or by its name and an optional tag."
  })
)

export type PhoenixPromptSelectorKind = typeof PhoenixPromptSelectorKind.Type

export declare namespace PhoenixPromptSelectorKind {
  /**
   * Encoded string literal for {@link PhoenixPromptSelectorKind}.
   *
   * @see {@link PhoenixPromptSelectorKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "PromptId" | "VersionId" | "Name"
}

/**
 * A prompt found by its id: its latest version.
 *
 * @see {@link PhoenixPromptById.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptById extends S.Opaque<PhoenixPromptById, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(PhoenixPromptSelectorKind.Enum.PromptId).pipe(
      S.annotateKey({ description: "Found by the prompt's id" })
    ),
    promptId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the prompt" }))
  }).pipe($I.annotate("PhoenixPromptById", { description: "A prompt found by its id: its latest version." }))
) {}

export declare namespace PhoenixPromptById {
  /**
   * Encoded representation of {@link PhoenixPromptById}.
   *
   * @see {@link PhoenixPromptById} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: "PromptId"
    readonly promptId: string
  }
}

/**
 * A prompt version found by its own id.
 *
 * @see {@link PhoenixPromptByVersionId.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptByVersionId extends S.Opaque<PhoenixPromptByVersionId, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(PhoenixPromptSelectorKind.Enum.VersionId).pipe(
      S.annotateKey({ description: "Found by a version's id" })
    ),
    versionId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the prompt version" }))
  }).pipe($I.annotate("PhoenixPromptByVersionId", { description: "A prompt version found by its own id." }))
) {}

export declare namespace PhoenixPromptByVersionId {
  /**
   * Encoded representation of {@link PhoenixPromptByVersionId}.
   *
   * @see {@link PhoenixPromptByVersionId} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: "VersionId"
    readonly versionId: string
  }
}

/**
 * A prompt found by its name: the version under a tag, or the latest when no tag is given.
 *
 * @see {@link PhoenixPromptByName.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptByName extends S.Opaque<PhoenixPromptByName, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(PhoenixPromptSelectorKind.Enum.Name).pipe(S.annotateKey({ description: "Found by the prompt's name" })),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The prompt's name" })),
    tag: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The tag of the version wanted, when not the latest" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PhoenixPromptByName", {
      description: "A prompt found by its name: the version under a tag, or the latest when no tag is given."
    })
  )
) {}

export declare namespace PhoenixPromptByName {
  /**
   * Encoded representation of {@link PhoenixPromptByName}.
   *
   * @see {@link PhoenixPromptByName} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly kind: "Name"
    readonly name: string
    readonly tag?: string
  }
}

const promptSelectorCases = {
  PromptId: PhoenixPromptById,
  VersionId: PhoenixPromptByVersionId,
  Name: PhoenixPromptByName
} satisfies {
  readonly [Kind in PhoenixPromptSelectorKind]: S.Constraint & { readonly Type: { readonly kind: Kind } }
}

/**
 * How a prompt is read: by its id, by a version's id, or by its name and an optional tag.
 *
 * **Example** (Reading a prompt by its name)
 *
 * ```ts
 * import { PhoenixPromptByName, PhoenixPromptSelector } from "@beep/phoenix/PhoenixModels"
 *
 * PhoenixPromptSelector.match(PhoenixPromptByName.make({ name: "review-evaluator" }), {
 *   PromptId: () => "by id",
 *   VersionId: () => "by version",
 *   Name: (selector) => selector.name
 * })
 * // => "review-evaluator"
 * ```
 *
 * @see {@link PhoenixPromptSelector.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixPromptSelector = PhoenixPromptSelectorKind.mapMembers(
  Tuple.evolve([
    (member) => promptSelectorCases[member.literal],
    (member) => promptSelectorCases[member.literal],
    (member) => promptSelectorCases[member.literal]
  ])
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("PhoenixPromptSelector", {
    description: "How a prompt is read: by its id, by a version's id, or by its name and an optional tag."
  })
)

export type PhoenixPromptSelector = typeof PhoenixPromptSelector.Type

export declare namespace PhoenixPromptSelector {
  /**
   * Encoded representation of {@link PhoenixPromptSelector}.
   *
   * @see {@link PhoenixPromptSelector} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = PhoenixPromptById.Encoded | PhoenixPromptByVersionId.Encoded | PhoenixPromptByName.Encoded
}

/**
 * The prompt version a selector found, if it found one.
 *
 * @see {@link PhoenixPromptReadResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixPromptReadResult extends S.Opaque<PhoenixPromptReadResult, { readonly brand: unique symbol }>()(
  S.Struct({
    promptVersionId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Phoenix's id of the version found, when the selector found one" }),
      S.OptionFromNullOr
    )
  }).pipe(
    $I.annotate("PhoenixPromptReadResult", { description: "The prompt version a selector found, if it found one." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixPromptReadResult {
  /**
   * Encoded representation of {@link PhoenixPromptReadResult}.
   *
   * @see {@link PhoenixPromptReadResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly promptVersionId: string | null
  }
}

const repetitionsDefault = Effect.succeed(1)

/**
 * An experiment record to create over a dataset, without running any model.
 *
 * @see {@link PhoenixExperimentCreateInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixExperimentCreateInput extends S.Opaque<
  PhoenixExperimentCreateInput,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    datasetId: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset the experiment runs over" })),
    datasetVersionId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The dataset version, when not the latest" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    experimentName: S.String.pipe(
      S.annotateKey({ description: "The experiment's name, when it is given one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    experimentDescription: S.String.pipe(
      S.annotateKey({ description: "What the experiment is for, when it is described" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    experimentMetadata: Payload.pipe(
      S.annotateKey({ description: "The experiment's metadata" }),
      S.withConstructorDefault(emptyPayload),
      S.withDecodingDefaultTypeKey(emptyPayload)
    ),
    repetitions: Repetitions.pipe(
      S.annotateKey({ description: "How many times each example is run" }),
      S.withConstructorDefault(repetitionsDefault),
      S.withDecodingDefaultTypeKey(repetitionsDefault)
    ),
    splits: S.Array(S.String).pipe(
      S.annotateKey({ description: "The dataset splits it runs over, when only some are wanted" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PhoenixExperimentCreateInput", {
      description: "An experiment record to create over a dataset, without running any model."
    })
  )
) {}

export declare namespace PhoenixExperimentCreateInput {
  /**
   * Encoded representation of {@link PhoenixExperimentCreateInput}.
   *
   * @see {@link PhoenixExperimentCreateInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly datasetId: string
    readonly datasetVersionId?: string
    readonly experimentName?: string
    readonly experimentDescription?: string
    readonly experimentMetadata?: { readonly [key: string]: unknown }
    readonly repetitions?: number
    readonly splits?: ReadonlyArray<string>
  }
}

/**
 * What Phoenix holds about an experiment record: its dataset, its runs counted, and its metadata.
 *
 * @see {@link PhoenixExperimentInfoResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixExperimentInfoResult extends S.Opaque<
  PhoenixExperimentInfoResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    experimentId: S.NonEmptyString.pipe(S.annotateKey({ description: "Phoenix's id of the experiment" })),
    datasetId: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset it runs over" })),
    datasetVersionId: S.NonEmptyString.pipe(S.annotateKey({ description: "The dataset version it runs over" })),
    projectName: S.String.pipe(
      S.annotateKey({ description: "The project its runs are traced under, when it has one" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    metadata: Payload.pipe(
      S.annotateKey({ description: "The experiment's metadata" }),
      S.withConstructorDefault(emptyPayload),
      S.withDecodingDefaultTypeKey(emptyPayload)
    ),
    repetitions: Repetitions.pipe(S.annotateKey({ description: "How many times each example is run" })),
    exampleCount: Count.pipe(S.annotateKey({ description: "How many examples it runs over" })),
    successfulRunCount: Count.pipe(S.annotateKey({ description: "How many runs succeeded" })),
    failedRunCount: Count.pipe(S.annotateKey({ description: "How many runs failed" })),
    missingRunCount: Count.pipe(S.annotateKey({ description: "How many runs have not been made" }))
  }).pipe(
    $I.annotate("PhoenixExperimentInfoResult", {
      description: "What Phoenix holds about an experiment record: its dataset, its runs counted, and its metadata."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixExperimentInfoResult {
  /**
   * Encoded representation of {@link PhoenixExperimentInfoResult}.
   *
   * @see {@link PhoenixExperimentInfoResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly experimentId: string
    readonly datasetId: string
    readonly datasetVersionId: string
    readonly projectName?: string | null | undefined
    readonly metadata?: { readonly [key: string]: unknown }
    readonly repetitions: number
    readonly exampleCount: number
    readonly successfulRunCount: number
    readonly failedRunCount: number
    readonly missingRunCount: number
  }
}

const annotatorKindDefault = Effect.succeed(PhoenixAnnotatorKind.Enum.CODE)
const syncDefault = Effect.succeed(true)

/**
 * One annotation to write on a span, a session or a trace.
 *
 * **Details**
 *
 * The annotator is `CODE` and the write synchronous unless set.
 *
 * **Example** (Labelling a trace)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { PhoenixAnnotationInput } from "@beep/phoenix/PhoenixModels"
 *
 * PhoenixAnnotationInput.make({
 *   name: "agent.outcome",
 *   targetKind: "Trace",
 *   targetId: "trace-id",
 *   label: O.some("passed")
 * }).annotatorKind
 * // => "CODE"
 * ```
 *
 * @see {@link PhoenixAnnotationInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixAnnotationInput extends S.Opaque<PhoenixAnnotationInput, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The annotation's name" })),
    targetKind: PhoenixAnnotationTargetKind.pipe(S.annotateKey({ description: "What the annotation is written on" })),
    targetId: S.NonEmptyString.pipe(S.annotateKey({ description: "The span, session or trace id it is written on" })),
    annotatorKind: PhoenixAnnotatorKind.pipe(
      S.annotateKey({ description: "Who wrote the annotation" }),
      S.withConstructorDefault(annotatorKindDefault),
      S.withDecodingDefaultTypeKey(annotatorKindDefault)
    ),
    label: S.String.pipe(
      S.annotateKey({ description: "The annotation's label, when it has one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    score: S.Finite.pipe(
      S.annotateKey({ description: "The annotation's score, when it has one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    explanation: S.String.pipe(
      S.annotateKey({ description: "Why the label or score was given, when it is said" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    identifier: S.String.pipe(
      S.annotateKey({ description: "A stable id that makes a second write replace the first, when one is given" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    metadata: Payload.pipe(
      S.annotateKey({ description: "The annotation's metadata" }),
      S.withConstructorDefault(emptyPayload),
      S.withDecodingDefaultTypeKey(emptyPayload)
    ),
    sync: S.Boolean.pipe(
      S.annotateKey({ description: "Whether Phoenix writes the annotation before it answers" }),
      S.withConstructorDefault(syncDefault),
      S.withDecodingDefaultTypeKey(syncDefault)
    )
  }).pipe(
    $I.annotate("PhoenixAnnotationInput", { description: "One annotation to write on a span, a session or a trace." })
  )
) {}

export declare namespace PhoenixAnnotationInput {
  /**
   * Encoded representation of {@link PhoenixAnnotationInput}.
   *
   * @see {@link PhoenixAnnotationInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly targetKind: PhoenixAnnotationTargetKind.Encoded
    readonly targetId: string
    readonly annotatorKind?: PhoenixAnnotatorKind.Encoded
    readonly label?: string
    readonly score?: number
    readonly explanation?: string
    readonly identifier?: string
    readonly metadata?: { readonly [key: string]: unknown }
    readonly sync?: boolean
  }
}

/**
 * The annotation a write made, and what it was written on.
 *
 * @see {@link PhoenixAnnotationWriteResult.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixAnnotationWriteResult extends S.Opaque<
  PhoenixAnnotationWriteResult,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    annotationId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Phoenix's id of the annotation, when it answered with one" }),
      S.OptionFromNullOr
    ),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The annotation's name" })),
    targetKind: PhoenixAnnotationTargetKind.pipe(S.annotateKey({ description: "What it was written on" })),
    targetId: S.NonEmptyString.pipe(S.annotateKey({ description: "The span, session or trace id it was written on" }))
  }).pipe(
    $I.annotate("PhoenixAnnotationWriteResult", {
      description: "The annotation a write made, and what it was written on."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace PhoenixAnnotationWriteResult {
  /**
   * Encoded representation of {@link PhoenixAnnotationWriteResult}.
   *
   * @see {@link PhoenixAnnotationWriteResult} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly annotationId: string | null
    readonly name: string
    readonly targetKind: PhoenixAnnotationTargetKind.Encoded
    readonly targetId: string
  }
}

/** A free-form text value of a stored span, bounded so one span cannot flood its reader. */
const SpanText = S.String.check(S.isMaxLength(4096))

/** A trace id as Phoenix stores it: 32 lower-case hex digits. */
const TraceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/))

/** A span id as Phoenix stores it: sixteen lower-case hex digits. */
const SpanId = S.String.check(S.isPattern(/^[0-9a-f]{16}$/))

/**
 * One span to look up by its exact identity, and the only attribute keys its reader may return.
 *
 * **Details**
 *
 * The caller owns the list of attribute keys. An attribute not in it, and every event and message of the span, never
 * leaves the reader.
 *
 * **Example** (Looking up one span)
 *
 * ```ts
 * import { PhoenixSpanLookup } from "@beep/phoenix/PhoenixModels"
 *
 * PhoenixSpanLookup.make({
 *   project: "agent-loop",
 *   traceId: "0123456789abcdef0123456789abcdef",
 *   spanId: "0123456789abcdef",
 *   attributeKeys: ["agent.outcome"]
 * }).project
 * // => "agent-loop"
 * ```
 *
 * @see {@link PhoenixSpanLookup.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixSpanLookup extends S.Opaque<PhoenixSpanLookup, { readonly brand: unique symbol }>()(
  S.Struct({
    project: S.String.check(S.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/)).pipe(
      S.annotateKey({ description: "The Phoenix project the span is stored under" })
    ),
    traceId: TraceId.pipe(S.annotateKey({ description: "The span's trace id" })),
    spanId: SpanId.pipe(S.annotateKey({ description: "The span's own id" })),
    attributeKeys: S.Array(S.String.check(S.isMinLength(1), S.isMaxLength(128)))
      .check(S.isMaxLength(64))
      .pipe(S.annotateKey({ description: "The only attribute keys the reader may return" }))
  }).pipe(
    $I.annotate("PhoenixSpanLookup", {
      description: "One span to look up by its exact identity, and the only attribute keys its reader may return."
    })
  )
) {}

export declare namespace PhoenixSpanLookup {
  /**
   * Encoded representation of {@link PhoenixSpanLookup}.
   *
   * @see {@link PhoenixSpanLookup} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly project: string
    readonly traceId: string
    readonly spanId: string
    readonly attributeKeys: ReadonlyArray<string>
  }
}

/**
 * The status Phoenix stores for a span, in its own words.
 *
 * @see {@link PhoenixSpanStatus.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Phoenix's span API names its status codes in upper case
export const PhoenixSpanStatus = LiteralKit(["OK", "ERROR", "UNSET"]).pipe(
  $I.annotate("PhoenixSpanStatus", { description: "The status Phoenix stores for a span, in its own words." })
)

export type PhoenixSpanStatus = typeof PhoenixSpanStatus.Type

export declare namespace PhoenixSpanStatus {
  /**
   * Encoded string literal for {@link PhoenixSpanStatus}.
   *
   * @see {@link PhoenixSpanStatus} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "OK" | "ERROR" | "UNSET"
}

/**
 * The value of one stored span attribute the reader returns: a bounded word, a number or a flag.
 *
 * @see {@link PhoenixSpanAttributeValue.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixSpanAttributeValue = S.Union([SpanText, S.Finite, S.Boolean]).pipe(
  $I.annotate("PhoenixSpanAttributeValue", {
    description: "The value of one stored span attribute the reader returns: a bounded word, a number or a flag."
  })
)

export type PhoenixSpanAttributeValue = typeof PhoenixSpanAttributeValue.Type

export declare namespace PhoenixSpanAttributeValue {
  /**
   * Encoded value for {@link PhoenixSpanAttributeValue}.
   *
   * @see {@link PhoenixSpanAttributeValue} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string | number | boolean
}

/**
 * One stored span as its reader returns it: its identity, name, kind, times and status, and the attributes asked for.
 *
 * **Details**
 *
 * A span read back is evidence that Phoenix stored it when it was asked, not a promise that it keeps it.
 *
 * @see {@link PhoenixStoredSpan.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixStoredSpan extends S.Opaque<PhoenixStoredSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    traceId: TraceId.pipe(S.annotateKey({ description: "The span's trace id" })),
    spanId: SpanId.pipe(S.annotateKey({ description: "The span's own id" })),
    parentId: SpanId.pipe(
      S.annotateKey({ description: "The id of the span's parent, when it has one" }),
      S.OptionFromNullOr
    ),
    name: SpanText.pipe(S.annotateKey({ description: "The span's name" })),
    kind: SpanText.pipe(S.annotateKey({ description: "The span's kind, as Phoenix stores it" })),
    startTime: S.String.check(S.isMaxLength(64)).pipe(S.annotateKey({ description: "When the span started" })),
    endTime: S.String.check(S.isMaxLength(64)).pipe(S.annotateKey({ description: "When the span ended" })),
    status: PhoenixSpanStatus.pipe(S.annotateKey({ description: "The span's status" })),
    attributes: S.Record(S.String, PhoenixSpanAttributeValue).pipe(
      S.annotateKey({ description: "The span's attributes, only those the lookup asked for" })
    )
  }).pipe(
    $I.annotate("PhoenixStoredSpan", {
      description:
        "One stored span as its reader returns it: its identity, name, kind, times and status, and the attributes asked for."
    })
  )
) {}

export declare namespace PhoenixStoredSpan {
  /**
   * Encoded representation of {@link PhoenixStoredSpan}.
   *
   * @see {@link PhoenixStoredSpan} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly traceId: string
    readonly spanId: string
    readonly parentId: string | null
    readonly name: string
    readonly kind: string
    readonly startTime: string
    readonly endTime: string
    readonly status: PhoenixSpanStatus.Encoded
    readonly attributes: { readonly [key: string]: PhoenixSpanAttributeValue.Encoded }
  }
}
