/**
 * Sanitized-span wrapper.
 *
 * **Details**
 *
 * `Toolkit` dispatch annotates the current span with the tool's raw,
 * undecoded call arguments before decoding or validation runs, and raw user
 * input must never reach a span. `Effect.annotateCurrentSpan` mutates
 * whatever `Tracer.Span` object is already the fiber's current span — it does
 * not re-resolve the `Tracer` service — so suppressing the attribute
 * requires the current span itself to already be filtering by the time
 * `Toolkit`'s dispatch runs.
 *
 * {@link withSanitizedToolSpan} does exactly that: it wraps the ambient
 * `Tracer` in a filtering proxy and opens a **new** span through that proxy
 * around the wrapped effect, so the span that becomes current for the
 * toolkit dispatch is already filtering.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual, pipe } from "effect/Function"
import type * as JsonSchema from "effect/JsonSchema"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as AiError from "effect/ai/AiError"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import { UnknownValue } from "@beep/schema/Wire"
import { unsafeAssert } from "@beep/unsafe-assert"

import { ToolHandlerPayload, translateApiKeyRequired } from "./ApiKeyRequired.ts"
import { CurrentMcpCaller, CurrentMcpDispatchAnchor, McpCallerIdentity } from "./McpCaller.ts"
import { $I } from "./internal/identity.ts"

/**
 * Span attribute keys suppressed by default: the raw tool call arguments.
 *
 * **Details**
 *
 * `Toolkit.handle` and `McpServer` record the arguments under
 * `gen_ai.tool.call.arguments` whenever `Toolkit.RecordToolArguments` is
 * `true`; earlier releases set them under `parameters` on every call. Both
 * keys stay denied, so turning the upstream setting on never leaks them.
 *
 * **Example** (Read the default sanitized keys)
 *
 * ```ts
 * import { defaultSanitizedSpanKeys } from "@beep/mcp-kit/SanitizedSpan"
 *
 * defaultSanitizedSpanKeys // => ["parameters", "gen_ai.tool.call.arguments"]
 * ```
 *
 * @category constants
 */
export const defaultSanitizedSpanKeys: ReadonlyArray<string> = ["parameters", "gen_ai.tool.call.arguments"]

/**
 * Wraps a `Tracer` so that any span it creates suppresses attribute values
 * set under the given keys, while every other attribute passes through
 * unchanged.
 *
 * **Details**
 *
 * The span the wrapped tracer creates is returned as is, with its
 * `attribute` method replaced by a filtering one, so every other member of
 * the span (its identity, its relationships, `end`, `event`, `addLinks`)
 * stays the span's own.
 *
 * @category combinators
 */
export const sanitizeTracerAttributes: {
  /**
   * Data-last: the denied keys first, giving a function over a tracer.
   *
   * **Example** (Wrap a tracer in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { defaultSanitizedSpanKeys, sanitizeTracerAttributes } from "@beep/mcp-kit/SanitizedSpan"
   *
   * const program = Effect.tracer.pipe(
   *   Effect.map(sanitizeTracerAttributes(defaultSanitizedSpanKeys)),
   *   Effect.map((sanitized) => typeof sanitized.span)
   * )
   * Effect.runSync(program) // => "function"
   * ```
   */
  (sanitizedKeys: ReadonlyArray<string>): (tracer: Tracer.Tracer) => Tracer.Tracer
  /**
   * Data-first: the tracer and the denied keys in one call.
   *
   * **Example** (Wrap a tracer suppressing keys)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { sanitizeTracerAttributes } from "@beep/mcp-kit/SanitizedSpan"
   *
   * const program = Effect.tracer.pipe(
   *   Effect.map((tracer) => typeof sanitizeTracerAttributes(tracer, ["parameters"]).span)
   * )
   * Effect.runSync(program) // => "function"
   * ```
   */
  (tracer: Tracer.Tracer, sanitizedKeys: ReadonlyArray<string>): Tracer.Tracer
} = dual(2, (tracer: Tracer.Tracer, sanitizedKeys: ReadonlyArray<string>): Tracer.Tracer =>
  Tracer.make({
    context: tracer.context,
    span(options) {
      const span = tracer.span(options)
      const record = span.attribute.bind(span)
      span.attribute = (key: string, value: unknown): void => {
        if (!A.contains(sanitizedKeys, key)) {
          record(key, value)
        }
      }
      return span
    }
  })
)

/**
 * Runs `effect` inside a freshly opened span named `spanName`, created
 * through a sanitizing tracer that suppresses {@link defaultSanitizedSpanKeys}
 * on every attribute set during the span's lifetime — including the raw
 * arguments `Toolkit` dispatch sets via `Effect.annotateCurrentSpan`.
 *
 * **When to use**
 *
 * Use to wrap MCP `tools/call` dispatch (e.g. around
 * `built.handle(name, params)` or `McpServer.callTool(...)`) so tool
 * parameters never reach exported span attributes.
 *
 * **Gotchas**
 *
 * To deny other keys, open the span yourself through
 * {@link sanitizeTracerAttributes} with your own key list.
 *
 * @category combinators
 */
export const withSanitizedToolSpan: {
  /**
   * Data-last: the span name first, giving a function over an effect.
   *
   * **Example** (Run under a sanitized span in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { withSanitizedToolSpan } from "@beep/mcp-kit/SanitizedSpan"
   *
   * Effect.runSync(Effect.succeed("done").pipe(withSanitizedToolSpan("mcp.tool.call"))) // => "done"
   * ```
   */
  (spanName: string): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * Data-first: the effect and the span name in one call.
   *
   * **Example** (Run under a sanitized span)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { withSanitizedToolSpan } from "@beep/mcp-kit/SanitizedSpan"
   *
   * const work = Effect.succeed("done")
   * const traced = withSanitizedToolSpan(work, "mcp.tool.call")
   * Effect.runSync(traced) // => "done"
   * ```
   */
  <A, E, R>(effect: Effect.Effect<A, E, R>, spanName: string): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, spanName: string): Effect.Effect<A, E, R> =>
  Effect.tracer.pipe(
    Effect.flatMap((tracer) =>
      effect.pipe(
        Effect.withSpan(spanName),
        Effect.withTracer(sanitizeTracerAttributes(tracer, defaultSanitizedSpanKeys))
      )
    )
  )
)

type JsonObject = R.ReadonlyRecord<string, unknown>

const mcpSessionIdHeader = "mcp-session-id" as const

const toolBoundaryFailureText = "Tool call failed before producing a structured result."

const isJsonObject = (value: unknown): value is JsonObject => P.isObject(value) && !A.isArray(value)

const localDefsRefPrefix = "#/$defs/"

const decodeJsonPointerSegment = (segment: string): string =>
  pipe(segment, Str.replaceAll("~1", "/"), Str.replaceAll("~0", "~"))

const localDefsRefKey = (ref: string): O.Option<string> =>
  Str.startsWith(localDefsRefPrefix)(ref)
    ? O.some(decodeJsonPointerSegment(Str.slice(localDefsRefPrefix.length)(ref)))
    : O.none()

// literal-case: JSON Schema's own type words.
const hasNullType = S.is(S.Struct({ type: S.Literal("null") }))

// literal-case: JSON Schema's own type words.
const hasObjectType = S.is(S.Struct({ type: S.Literal("object") }))

const isNonNullWildcard = (target: JsonObject): boolean => !("type" in target) && hasNullType(target.not)

const hasObjectBranch = (target: JsonObject): boolean => A.isArray(target.anyOf) && A.some(target.anyOf, hasObjectType)

const isObjectInputTarget = (target: JsonObject): boolean => isNonNullWildcard(target) || hasObjectBranch(target)

const withTopLevelObjectInputSchema = (schema: JsonObject): JsonObject =>
  hasObjectType(schema) || !isObjectInputTarget(schema) ? schema : { type: "object", ...schema }

/**
 * Test-only handle for the wire input-schema patch helper.
 *
 * **Example** (Patch a wildcard input schema)
 *
 * ```ts
 * import { withTopLevelObjectInputSchemaForTesting } from "@beep/mcp-kit/SanitizedSpan"
 *
 * withTopLevelObjectInputSchemaForTesting({ not: { type: "null" } }).type // => "object"
 * ```
 *
 * @category combinators
 */
export const withTopLevelObjectInputSchemaForTesting = withTopLevelObjectInputSchema

// Adapted from effect's McpServer toolJsonSchema and structured-output resolveTopLevelReference (MIT).
const inlineTopLevelReference = (
  document: JsonSchema.Document<"draft-2020-12">
): JsonSchema.Document<"draft-2020-12"> => {
  const ref = document.schema.$ref
  if (!P.isString(ref)) {
    return document
  }
  return localDefsRefKey(ref).pipe(
    O.flatMap((key) => R.get(document.definitions, key)),
    O.match({
      onNone: () => document,
      onSome: (schema) => ({ ...document, schema })
    })
  )
}

const referencedIdentifier = (reference: {
  readonly ast: SchemaAST.AST
  readonly identifier: string | undefined
}): string | undefined =>
  SchemaAST.isObjects(reference.ast) || SchemaAST.isArrays(reference.ast) || SchemaAST.isDeclaration(reference.ast)
    ? reference.identifier
    : undefined

const toolJsonSchema = (render: { readonly schema: S.Constraint; readonly strict: boolean }): JsonObject => {
  const document = inlineTopLevelReference(
    S.toJsonSchemaDocument(render.schema, {
      onExcessProperty: render.strict ? "error" : "ignore",
      referencePolicy: referencedIdentifier
    })
  )
  return R.isEmptyReadonlyRecord(document.definitions)
    ? document.schema
    : { ...document.schema, $defs: document.definitions }
}

const omitRequestServices = Context.omit(
  McpSchema.McpRequestContext,
  McpSchema.McpServerClient,
  HttpServerRequest.HttpServerRequest,
  References.CurrentLogLevel,
  CurrentMcpDispatchAnchor
)

const isToolParameterValidationError = S.is(AiError.ToolParameterValidationError)

const isParameterValidationError = (
  error: unknown
): error is AiError.AiError & { readonly reason: AiError.ToolParameterValidationError } =>
  AiError.isAiError(error) && isToolParameterValidationError(error.reason)

const boundaryFailureResult = McpSchema.CallToolResult.make({
  isError: true,
  content: [{ type: "text", text: toolBoundaryFailureText }]
})

const readCaller = (transport: {
  readonly requestContext: O.Option<McpSchema.McpRequestContext["Service"]>
  readonly client: O.Option<McpSchema.McpServerClient["Service"]>
  readonly httpRequest: O.Option<HttpServerRequest.HttpServerRequest>
}): O.Option<McpCallerIdentity> => {
  const clientId = transport.requestContext.pipe(
    O.map((context) => context.clientId),
    O.orElse(() => transport.client.pipe(O.map((current) => current.clientId)))
  )
  const sessionId = transport.client.pipe(
    O.flatMap(() => transport.httpRequest),
    O.flatMap((request) => Headers.get(request.headers, mcpSessionIdHeader).pipe(O.filter(Str.isNonEmpty)))
  )
  return clientId.pipe(O.map((id) => McpCallerIdentity.make({ clientId: S.Natural.make(id), sessionId })))
}

/**
 * A tool's encoded result that JSON cannot write.
 *
 * **Details**
 *
 * A defect the dispatch scrubs to the boundary text.
 *
 * @see {@link ToolResultUnencodable.Encoded} for the `_tag` field
 * @category errors
 */
export class ToolResultUnencodable extends S.TaggedError<ToolResultUnencodable, { readonly brand: unique symbol }>(
  $I.id("ToolResultUnencodable")
)(
  "ToolResultUnencodable",
  {},
  {
    description: "A tool's encoded result that JSON cannot write."
  }
) {}

export declare namespace ToolResultUnencodable {
  /**
   * Encoded representation of {@link ToolResultUnencodable}.
   *
   * @see {@link ToolResultUnencodable} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolResultUnencodable"
  }
}

/**
 * A strict tool whose input is a raw JSON Schema, which sanitizedToolkit cannot validate strictly.
 *
 * **Details**
 *
 * A defect that fails the layer build.
 *
 * @see {@link StrictDynamicToolRefused.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StrictDynamicToolRefused extends S.TaggedError<
  StrictDynamicToolRefused,
  { readonly brand: unique symbol }
>($I.id("StrictDynamicToolRefused"))(
  "StrictDynamicToolRefused",
  {
    message: S.String
  },
  {
    description: "A strict tool whose input is a raw JSON Schema, which sanitizedToolkit cannot validate strictly."
  }
) {
  static readonly is = S.is(this)
}

export declare namespace StrictDynamicToolRefused {
  /**
   * Encoded representation of {@link StrictDynamicToolRefused}.
   *
   * @see {@link StrictDynamicToolRefused} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StrictDynamicToolRefused"
    readonly message: string
  }
}

/**
 * A tool whose rendered input or output JSON Schema the MCP wire schema refuses.
 *
 * **Details**
 *
 * A defect that fails the layer build.
 *
 * @see {@link WireToolSchemaRefused.Encoded} for the `_tag` and `tool` fields
 * @category errors
 */
export class WireToolSchemaRefused extends S.TaggedError<WireToolSchemaRefused, { readonly brand: unique symbol }>(
  $I.id("WireToolSchemaRefused")
)(
  "WireToolSchemaRefused",
  {
    tool: S.String
  },
  {
    description: "A tool whose rendered input or output JSON Schema the MCP wire schema refuses."
  }
) {}

export declare namespace WireToolSchemaRefused {
  /**
   * Encoded representation of {@link WireToolSchemaRefused}.
   *
   * @see {@link WireToolSchemaRefused} for the schema that checks the `_tag` and `tool` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WireToolSchemaRefused"
    readonly tool: string
  }
}

const textContent = (encoded: unknown): Effect.Effect<McpSchema.CallToolResult["content"]> =>
  P.isUndefined(encoded)
    ? Effect.succeed([])
    : UnknownValue.FromJson.encodeUnknownEffect(encoded).pipe(
        Effect.map((text): McpSchema.CallToolResult["content"] => [{ type: "text", text }]),
        Effect.catch(() => Effect.die(ToolResultUnencodable.make({})))
      )

const plainToolResult = (result: Tool.HandlerResult<Tool.Any>): Effect.Effect<McpSchema.CallToolResult> =>
  !result.isFailure && P.isUndefined(result.result)
    ? Effect.succeed(McpSchema.CallToolResult.make({ isError: false, content: [] }))
    : textContent(result.encodedResult).pipe(
        Effect.map((content) =>
          McpSchema.CallToolResult.make({
            isError: result.isFailure,
            ...(result.isFailure || !isJsonObject(result.encodedResult)
              ? {}
              : { structuredContent: result.encodedResult }),
            content
          })
        )
      )

const failureOriginOf = (result: Tool.HandlerResult<Tool.Any>): Tool.FailureOrigin =>
  P.isUndefined(result.failureOrigin) ? "result" : result.failureOrigin

const projectToolResult =
  <R>(classify: (cause: Cause.Cause<unknown>) => Effect.Effect<McpSchema.CallToolResult, McpSchema.InvalidParams, R>) =>
  (result: Tool.HandlerResult<Tool.Any>): Effect.Effect<McpSchema.CallToolResult, McpSchema.InvalidParams, R> =>
    result.isFailure && result.failureOrigin !== "handler"
      ? classify(
          Cause.fail(result.result).pipe(Cause.annotate(Context.make(Toolkit.FailureOrigin, failureOriginOf(result))))
        )
      : translateApiKeyRequired(
          ToolHandlerPayload.make({ result: result.result, encodedResult: result.encodedResult })
        ).pipe(
          O.match({
            onNone: () => plainToolResult(result),
            onSome: Effect.succeed
          }),
          Effect.catchCause(classify)
        )

const makeInternalToolError =
  (services: Context.Context<never>) =>
  (cause: Cause.Cause<unknown>): Effect.Effect<McpSchema.CallToolResult> =>
    cause.pipe(
      Cause.findFail,
      Result.match({
        onFailure: (rest) => (Cause.hasDies(cause) ? reportInternalToolError(services)(cause) : Effect.failCause(rest)),
        onSuccess: () => reportInternalToolError(services)(cause)
      })
    )

const reportInternalToolError =
  (services: Context.Context<never>) =>
  (cause: Cause.Cause<unknown>): Effect.Effect<McpSchema.CallToolResult> =>
    Effect.logError("An MCP tool handler failed unexpectedly", cause).pipe(
      Effect.andThen(ErrorReporter.report(cause).pipe(Effect.provideContext(services))),
      Effect.as(boundaryFailureResult)
    )

const declaredFailureResult = <R>(declared: {
  readonly error: unknown
  readonly encodeFailure: (error: unknown) => Effect.Effect<unknown, S.SchemaError, R>
}): Effect.Effect<McpSchema.CallToolResult, S.SchemaError, R> =>
  declared.error instanceof Error
    ? Effect.succeed(
        McpSchema.CallToolResult.make({ isError: true, content: [{ type: "text", text: declared.error.message }] })
      )
    : declared.encodeFailure(declared.error).pipe(
        Effect.flatMap(textContent),
        Effect.map((content) => McpSchema.CallToolResult.make({ isError: true, content }))
      )

const makeToolFailureClassifier = <Tools extends Record<string, Tool.Any>>(classifier: {
  readonly tool: Tool.Any
  readonly internalToolError: (cause: Cause.Cause<unknown>) => Effect.Effect<McpSchema.CallToolResult>
}) => {
  const { internalToolError, tool } = classifier
  const isDeclaredFailure = S.is(tool.failureSchema)
  const encodeFailure = unsafeAssert<
    (error: unknown) => Effect.Effect<unknown, S.SchemaError, Tool.HandlerServices<Tools[keyof Tools]>>
  >(
    S.encodeUnknownEffect(tool.failureSchema),
    "Tool.Any types a failure schema's encoding services as unknown; a registered toolkit's handler services provide them."
  )
  return (
    cause: Cause.Cause<unknown>
  ): Effect.Effect<McpSchema.CallToolResult, McpSchema.InvalidParams, Tool.HandlerServices<Tools[keyof Tools]>> =>
    cause.pipe(
      Cause.findFail,
      Result.match({
        onFailure: () => internalToolError(cause),
        onSuccess: (failure) => {
          const error = failure.error
          const origin = Context.get(Cause.reasonAnnotations(failure), Toolkit.FailureOrigin)
          if (origin === "parameters" && isParameterValidationError(error)) {
            return Effect.fail(McpSchema.InvalidParams.make({ message: error.reason.message }))
          }
          return origin === "handler" && isDeclaredFailure(error)
            ? declaredFailureResult({ error, encodeFailure }).pipe(Effect.catchCause(internalToolError))
            : internalToolError(cause)
        }
      })
    )
}

interface WireToolSchemas {
  readonly inputSchema: McpSchema.ToolJson
  readonly outputSchema: McpSchema.ToolOutputJson
  readonly decodeOptions: SchemaAST.ParseOptions | undefined
}

const rawJsonSchemaOf = (tool: Tool.Any): O.Option<JsonObject> =>
  Tool.isDynamic(tool) ? O.fromUndefinedOr(tool.jsonSchema) : O.none()

const wireToolSchemas = Effect.fnUntraced(function* (tool: Tool.Any): Effect.fn.Return<WireToolSchemas> {
  const strict = Tool.getStrictMode(tool) === true
  const rawJsonSchema = rawJsonSchemaOf(tool)
  if (strict && O.isSome(rawJsonSchema)) {
    return yield* Effect.die(
      StrictDynamicToolRefused.make({
        message: `sanitizedToolkit cannot strictly validate the raw JSON Schema for tool '${tool.name}'; use an Effect Schema instead`
      })
    )
  }
  const refused = () => Effect.die(WireToolSchemaRefused.make({ tool: tool.name }))
  const outputSchema = yield* S.decodeEffect(McpSchema.ToolOutputJson)(
    toolJsonSchema({ schema: tool.successSchema, strict: false })
  ).pipe(Effect.catch(refused))
  const inputJson = O.match(rawJsonSchema, {
    onNone: () => withTopLevelObjectInputSchema(toolJsonSchema({ schema: tool.parametersSchema, strict })),
    onSome: withTopLevelObjectInputSchema
  })
  const inputSchema = yield* S.decodeUnknownEffect(McpSchema.ToolJson)(inputJson).pipe(Effect.catch(refused))
  const decodeOptions: SchemaAST.ParseOptions | undefined = strict ? { onExcessProperty: "error" } : undefined
  return { inputSchema, outputSchema, decodeOptions }
})

const optionalField = <K extends string, V>(field: {
  readonly key: K
  readonly value: O.Option<V>
}): Partial<Record<K, V>> =>
  O.match(field.value, {
    onNone: (): Partial<Record<K, V>> => ({}),
    onSome: (value): Partial<Record<K, V>> => R.singleton(field.key, value)
  })

const wireToolFor = (wire: { readonly tool: Tool.Any; readonly schemas: WireToolSchemas }): McpSchema.Tool => {
  const { schemas, tool } = wire
  const annotations = tool.annotations
  return McpSchema.Tool.make({
    name: tool.name,
    ...optionalField({ key: "description", value: O.fromUndefinedOr(Tool.getDescription(tool)) }),
    inputSchema: schemas.inputSchema,
    outputSchema: schemas.outputSchema,
    annotations: {
      ...optionalField({ key: "title", value: Context.getOption(annotations, Tool.Title) }),
      readOnlyHint: Context.get(annotations, Tool.Readonly),
      destructiveHint: Context.get(annotations, Tool.Destructive),
      idempotentHint: Context.get(annotations, Tool.Idempotent),
      openWorldHint: Context.get(annotations, Tool.OpenWorld)
    },
    ...optionalField({ key: "_meta", value: Context.getOption(annotations, Tool.Meta) })
  })
}

const readRequestCaller: Effect.Effect<O.Option<McpCallerIdentity>> = Effect.all(
  {
    requestContext: Effect.serviceOption(McpSchema.McpRequestContext),
    client: Effect.serviceOption(McpSchema.McpServerClient),
    httpRequest: Effect.serviceOption(HttpServerRequest.HttpServerRequest)
  },
  { concurrency: 1 }
).pipe(Effect.map(readCaller))

const toolHandlerKey = (toolId: string): Context.Key<never, Tool.Handler<string>> =>
  Context.Service<never, Tool.Handler<string>>(toolId)

const registerSanitizedToolkit = Effect.fnUntraced(function* <Tools extends Record<string, Tool.Any>>(
  toolkit: Toolkit.Toolkit<Tools>
): Effect.fn.Return<void, never, McpServer.McpServer | Tool.HandlersFor<Tools>> {
  const registry = yield* McpServer.McpServer
  const built = yield* toolkit.pipe(
    Effect.updateContext((context: Context.Context<Tool.HandlersFor<Tools>>) =>
      A.reduce(R.values<string, Tool.Any>(toolkit.tools), context, (services, tool) =>
        services.pipe(
          Context.getOption(toolHandlerKey(tool.id)),
          O.match({
            onNone: () => services,
            onSome: (handler) =>
              services.pipe(
                Context.add(toolHandlerKey(tool.id), {
                  ...handler,
                  context: omitRequestServices(handler.context)
                })
              )
          })
        )
      )
    )
  )
  const buildContext = yield* Effect.context<never>()
  const services = omitRequestServices(buildContext)
  const internalToolError = makeInternalToolError(services)
  for (const tool of R.values<string, Tool.Any>(built.tools)) {
    const schemas = yield* wireToolSchemas(tool)
    const classifyToolFailure = makeToolFailureClassifier<Tools>({ tool, internalToolError })
    yield* registry.addTool({
      tool: wireToolFor({ tool, schemas }),
      annotations: tool.annotations,
      handle: Effect.fn("McpKit.handle")(function* (
        payload: S.Json | undefined
      ): Effect.fn.Return<McpSchema.CallToolResult, McpSchema.InvalidParams> {
        const caller = yield* readRequestCaller
        const requestServices = unsafeAssert<Context.Context<Tool.HandlerServices<Tools[keyof Tools]>>>(
          Context.add(services, CurrentMcpCaller, caller),
          "The context captured at layer build holds the toolkit's handler services; its type there is Context<never>."
        )
        const params: S.Json = P.isNullish(payload) ? {} : payload
        return yield* withSanitizedToolSpan(
          built.handle(tool.name, params, undefined, schemas.decodeOptions),
          `mcp.tool.call.${tool.name}`
        ).pipe(
          Stream.unwrap,
          Stream.runLast,
          Effect.flatMap(Effect.fromOption),
          // A failure the projection classified (InvalidParams) is final: classifying it again would report it as an
          // internal error, so the stream's own failures and the projection are folded apart.
          Effect.matchCauseEffect({
            onFailure: classifyToolFailure,
            onSuccess: projectToolResult(classifyToolFailure)
          }),
          Effect.provideContext(requestServices)
        )
      })
    })
  }
})

/**
 * Registers an `effect/ai` `Toolkit` with the ambient `McpServer`,
 * wrapping every tool's dispatch in {@link withSanitizedToolSpan} so raw,
 * undecoded call parameters never reach span attributes.
 *
 * **When to use**
 *
 * Use as a drop-in replacement for `McpServer.toolkit(toolkit)` wherever a
 * host wants its tool dispatch spans sanitized; same signature, same
 * registration semantics (wire tool shape with `inputSchema`/`outputSchema`,
 * hint annotations, strict decode, upstream failure classification), with
 * the exclusions listed below.
 *
 * **Details**
 *
 * What differs from `McpServer.registerToolkit`:
 *
 * 1. Every dispatch runs under {@link withSanitizedToolSpan}: upstream
 *    offers no dispatch-wrapping seam, so the per-tool registration loop is
 *    mirrored here (wrapping the outer `callTool` site does not reach the
 *    stored closure).
 * 2. The dispatch provides `CurrentMcpCaller`, dual-read from
 *    `McpRequestContext` (every dispatch) or `McpServerClient` (initialized
 *    legacy sessions only); a stateless dispatch yields `sessionId: None`.
 * 3. A no-argument tool's `inputSchema` gains its top-level `type: "object"`
 *    (an empty parameter class renders as a non-null wildcard, or as an
 *    `anyOf` with an object branch, which `McpSchema.ToolJson` rejects).
 *    Scalar, union and template fragments are inlined rather than
 *    referenced, since upstream's template-pattern compiler cannot resolve
 *    reference parts; objects, arrays and declarations keep their `$defs`.
 * 4. The `api_key_required` envelope is projected as a non-error result by
 *    `translateApiKeyRequired`; every other failure follows upstream
 *    (declared failures are tool errors, invalid arguments are
 *    `InvalidParams`).
 * 5. Internal failures are logged, reported and scrubbed to a fixed boundary
 *    text, so schema stacks and local paths never reach the wire;
 *    interruption propagates.
 * 6. The dispatch anchor joins the request-scoped services omitted from the
 *    context captured at layer build, and each built handler's retained
 *    context is trimmed the same way, so a per-request value is never
 *    shadowed.
 *
 * **Example** (Register a sanitized toolkit)
 *
 * ```ts
 * import * as Tool from "effect/ai/Tool"
 * import * as Toolkit from "effect/ai/Toolkit"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as S from "effect/Schema"
 *
 * import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
 *
 * const ExampleTool = Tool.make("example_tool", { success: S.String })
 * const ExampleToolkit = Toolkit.make(ExampleTool)
 * const ExampleHandlersLive = ExampleToolkit.toLayer({ example_tool: () => Effect.succeed("ok") })
 *
 * const registered = sanitizedToolkit(ExampleToolkit).pipe(Layer.provide(ExampleHandlersLive))
 * Layer.isLayer(registered) // => true
 * ```
 *
 * @category layers
 */
export const sanitizedToolkit = <Tools extends Record<string, Tool.Any>>(
  toolkit: Toolkit.Toolkit<Tools>
): Layer.Layer<
  never,
  never,
  Tool.HandlersFor<Tools> | Exclude<Tool.HandlerServices<Tools>, McpSchema.McpRequestContext>
> => toolkit.pipe(registerSanitizedToolkit, Layer.effectDiscard, Layer.provide(McpServer.McpServer.layer))
