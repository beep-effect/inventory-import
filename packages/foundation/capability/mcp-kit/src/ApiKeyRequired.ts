/**
 * The `api_key_required` envelope and its protocol translation.
 *
 * **Details**
 *
 * A typed `failureMode: "return"` tool failure for `soft`-gated (or
 * key-optional `none`-gated) sources whose credential is absent at call
 * time. `effect/ai`'s `Toolkit` folds `"return"`-mode failures into
 * the handler's result stream as declared failures;
 * `McpServer.registerToolkit` projects every declared failure as
 * `CallToolResult({ isError: true })`. The kit's `sanitizedToolkit` instead
 * routes this one envelope through {@link translateApiKeyRequired}, the named
 * error translator at the kit protocol adapter: the envelope stays a
 * **non-error** `CallToolResult` with the encoded failure in
 * `content[].text` (never `structuredContent`, which must conform to the
 * tool's advertised `outputSchema`), so the calling model sees the
 * structured `api_key_required` reason and self-corrects instead of treating
 * the call as a hard failure. Every other failure keeps upstream semantics
 * (declared failures are tool errors, invalid arguments are JSON-RPC
 * `InvalidParams`).
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"

import { UnknownValue } from "@beep/schema/Wire"

import { SourceAuthRegistration } from "./SourceAuth.ts"
import { $I } from "./internal/identity.ts"

class ApiKeyRequiredFailureParams extends S.Opaque<ApiKeyRequiredFailureParams, { readonly brand: unique symbol }>()(
  S.Struct({
    tool: S.String.pipe(
      S.annotateKey({
        description: "Name of the tool that could not resolve its credential."
      })
    ),
    registration: SourceAuthRegistration.pipe(
      S.annotateKey({
        description: "Source registration whose credential is required by the tool."
      })
    )
  }).pipe(
    $I.annotate("ApiKeyRequiredFailureParams", {
      description: "Input payload for building an api_key_required tool failure."
    })
  )
) {}

type ApiKeyRequiredFailureParamsInput = Exclude<(typeof ApiKeyRequiredFailureParams)["~type.make.in"], void>

/**
 * Typed api_key_required tool failure for a source whose credential is absent at call time.
 *
 * **When to use**
 *
 * As a `Tool.make` `failure` schema with `failureMode: "return"`, for a
 * `soft`-gated (or key-optional) source.
 *
 * **Example** (Make a typed tool failure)
 *
 * ```ts
 * import { ApiKeyRequiredFailure } from "@beep/mcp-kit/ApiKeyRequired"
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const failure = ApiKeyRequiredFailure.make({
 *   tool: "search_patents",
 *   envVar: "USPTO_API_KEY",
 *   registration: SourceAuthRegistration.make({
 *     name: "USPTO Open Data Portal",
 *     envVar: "USPTO_API_KEY",
 *     gate: "soft"
 *   })
 * })
 * failure.error // => "api_key_required"
 * ```
 *
 * @see {@link ApiKeyRequiredFailure.Encoded} for fields such as `error` and `tool`
 * @see {@link SourceAuthRegistration} for the credential policy for the source
 * @category models
 */
export class ApiKeyRequiredFailure extends S.Opaque<ApiKeyRequiredFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the envelope's error word is what an MCP client reads.
    error: S.tag("api_key_required"),
    tool: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Name of the tool that could not resolve its credential."
      })
    ),
    envVar: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Environment variable the caller must populate to unlock this tool."
      })
    ),
    registration: SourceAuthRegistration.pipe(
      S.annotateKey({
        description: "Full source registration, including any signup URL."
      })
    )
  }).pipe(
    $I.annotate("ApiKeyRequiredFailure", {
      description: "Typed api_key_required tool failure for a source whose credential is absent at call time."
    })
  )
) {
  static readonly is = S.is(ApiKeyRequiredFailure)

  static readonly forTool = (params: ApiKeyRequiredFailureParamsInput): ApiKeyRequiredFailure =>
    ApiKeyRequiredFailure.make({
      tool: params.tool,
      envVar: params.registration.envVar,
      registration: params.registration
    })
}

export declare namespace ApiKeyRequiredFailure {
  /**
   * Encoded representation of {@link ApiKeyRequiredFailure}.
   *
   * @see {@link ApiKeyRequiredFailure} for the schema that checks fields such as `error` and `tool`
   * @category models
   */
  export interface Encoded {
    readonly error: "api_key_required"
    readonly tool: string
    readonly envVar: string
    readonly registration: SourceAuthRegistration.Encoded
  }
}

/**
 * Builds an {@link ApiKeyRequiredFailure} for the given tool and source
 * registration.
 *
 * **When to use**
 *
 * Use when a `soft`/`none`-gated tool's handler finds its resolved
 * credential absent: fail with
 * `Effect.fail(apiKeyRequiredFailure({ tool, registration }))`, with the tool
 * declared `failureMode: "return"`.
 *
 * **Example** (Build a failure from a registration)
 *
 * ```ts
 * import { apiKeyRequiredFailure } from "@beep/mcp-kit/ApiKeyRequired"
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const registration = SourceAuthRegistration.make({
 *   name: "USPTO Open Data Portal",
 *   envVar: "USPTO_API_KEY",
 *   gate: "soft"
 * })
 *
 * apiKeyRequiredFailure({ tool: "search_patents", registration }).envVar // => "USPTO_API_KEY"
 * ```
 *
 * @category constructors
 */
export const apiKeyRequiredFailure = (params: ApiKeyRequiredFailureParamsInput): ApiKeyRequiredFailure =>
  ApiKeyRequiredFailure.forTool(params)

/**
 * Guard for the `api_key_required` envelope.
 *
 * **Example** (Recognize the envelope)
 *
 * ```ts
 * import { isApiKeyRequiredFailure } from "@beep/mcp-kit/ApiKeyRequired"
 *
 * isApiKeyRequiredFailure({ error: "other" }) // => false
 * ```
 *
 * @category predicates
 */
export const isApiKeyRequiredFailure = ApiKeyRequiredFailure.is

/**
 * Decoded result and its JSON encoding, as carried by a Toolkit handler result.
 *
 * **Details**
 *
 * The pair a `Toolkit` handler result carries for a declared failure: the
 * decoded failure value and its JSON encoding. This is the input of
 * {@link translateApiKeyRequired}.
 *
 * **Example** (Build a payload)
 *
 * ```ts
 * import { ToolHandlerPayload } from "@beep/mcp-kit/ApiKeyRequired"
 *
 * const payload = ToolHandlerPayload.make({ result: { error: "other" }, encodedResult: { error: "other" } })
 * payload.encodedResult // => { error: "other" }
 * ```
 *
 * @see {@link ToolHandlerPayload.Encoded} for the `result` and `encodedResult` fields
 * @category models
 */
export class ToolHandlerPayload extends S.Opaque<ToolHandlerPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Unknown.pipe(S.annotateKey({ description: "Decoded handler result or declared failure value." })),
    encodedResult: S.Unknown.pipe(
      S.annotateKey({ description: "JSON encoding of `result`, as the Toolkit produced it." })
    )
  }).pipe(
    $I.annotate("ToolHandlerPayload", {
      description: "Decoded result and its JSON encoding, as carried by a Toolkit handler result."
    })
  )
) {}

export declare namespace ToolHandlerPayload {
  /**
   * Encoded representation of {@link ToolHandlerPayload}.
   *
   * @see {@link ToolHandlerPayload} for the schema that checks the `result` and `encodedResult` fields
   * @category models
   */
  export interface Encoded {
    readonly result: unknown
    readonly encodedResult: unknown
  }
}

const envelopeResult = (text: string): O.Option<McpSchema.CallToolResult> =>
  McpSchema.CallToolResult.makeOption({
    isError: false,
    content: [{ type: "text", text }]
  })

/**
 * Named error translator at the kit protocol adapter: turns a declared
 * `api_key_required` handler failure into a non-error `CallToolResult`
 * carrying the encoded envelope, and declines every other result.
 *
 * **Details**
 *
 * Takes the decoded failure and its JSON encoding (the pair the `Toolkit`
 * result stream already carries), so no re-encoding happens at the protocol
 * boundary. `None` means "not this envelope": the caller falls through to
 * upstream projection, where declared failures are tool errors and invalid
 * arguments are `InvalidParams`. An encoding JSON cannot write is also
 * `None`.
 *
 * **Gotchas**
 *
 * The envelope travels in `content[].text` only, never in `structuredContent`:
 * that field must conform to the tool's advertised `outputSchema`, which
 * describes the success value, not this failure.
 *
 * **Example** (Translate a declared failure)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { apiKeyRequiredFailure, ToolHandlerPayload, translateApiKeyRequired } from "@beep/mcp-kit/ApiKeyRequired"
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 *
 * const registration = SourceAuthRegistration.make({ name: "Example", envVar: "EXAMPLE_KEY", gate: "soft" })
 * const failure = apiKeyRequiredFailure({ tool: "example_tool", registration })
 * const translated = translateApiKeyRequired(
 *   ToolHandlerPayload.make({ result: failure, encodedResult: { error: "api_key_required" } })
 * )
 * translated.pipe(O.map((result) => result.isError)) // => O.some(false)
 * ```
 *
 * @category converting
 */
export const translateApiKeyRequired = (payload: ToolHandlerPayload): O.Option<McpSchema.CallToolResult> =>
  ApiKeyRequiredFailure.is(payload.result)
    ? UnknownValue.FromJson.encodeUnknownOption(payload.encodedResult).pipe(O.flatMap(envelopeResult))
    : O.none()
