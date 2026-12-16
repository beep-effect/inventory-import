/**
 * `sanitizedToolkit` suppresses raw tool `parameters` from reaching span
 * attributes end to end through the real `McpServer.callTool` dispatch
 * surface, not just the low-level `withSanitizedToolSpan` primitive, including
 * when dispatch happens later, outside the effect that registered the toolkit
 * (as a real stdio transport loop invokes `callTool` from its own,
 * separately scoped request handling).
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import { CurrentMcpCaller } from "@beep/mcp-kit/McpCaller"
import { StrictDynamicToolRefused, sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import type { ConformanceHttp } from "@beep/mcp-kit/test/ConformanceTestKit"
import { connectHttp, layerConformanceHttp } from "@beep/mcp-kit/test/ConformanceTestKit"
import { withJsonText } from "@beep/schema/Wire"
import { makeRecordingTracer } from "@beep/span-tests/RecordingTracer"

import { $I } from "../src/internal/identity.ts"
import { fixtureHost } from "./fixtures/FixtureHost.ts"
import { StubMcpClientLayer, makeStubMcpClient } from "./fixtures/McpClient.ts"
import { firstJson, firstText } from "./support/ToolText.ts"

const FixtureTool = Tool.make("fixture_tool", {
  parameters: S.Struct({ secret: S.String }),
  success: S.String
})

/**
 * The fixture's declared refusal.
 *
 * @category errors
 */
class ExpectedFixtureFailure extends S.TaggedError<ExpectedFixtureFailure, { readonly brand: unique symbol }>(
  $I.id("ExpectedFixtureFailure")
)("ExpectedFixtureFailure", { message: S.String }, { description: "The fixture's declared refusal." }) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

declare namespace ExpectedFixtureFailure {
  /**
   * Encoded representation of {@link ExpectedFixtureFailure}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExpectedFixtureFailure"
    readonly message: string
  }
}

const ExpectedFailureTool = Tool.make("expected_failure_tool", {
  failure: ExpectedFixtureFailure,
  failureMode: "return",
  success: S.String
})

/**
 * Named parameters, rendered through a `$ref`.
 *
 * @category models
 */
class RefParameters extends S.Opaque<RefParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    secret: S.String.pipe(S.annotateKey({ description: "A value the tool echoes." }))
  }).pipe($I.annotate("RefParameters", { description: "Named parameters, rendered through a `$ref`." }))
) {}

declare namespace RefParameters {
  /**
   * Encoded representation of {@link RefParameters}.
   *
   * @category models
   */
  export interface Encoded {
    readonly secret: string
  }
}

const RefTool = Tool.make("ref_tool", {
  parameters: RefParameters,
  success: S.String
})

/**
 * Named parameters with no fields.
 *
 * @category models
 */
class EmptyParameters extends S.Opaque<EmptyParameters, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("EmptyParameters", { description: "Named parameters with no fields." }))
) {}

declare namespace EmptyParameters {
  /**
   * Encoded representation of {@link EmptyParameters}.
   *
   * @category models
   */
  export interface Encoded {}
}

const EmptyParamsTool = Tool.make("empty_params_tool", {
  parameters: EmptyParameters,
  success: S.String
})

const CallerTool = Tool.make("caller_tool", { success: S.String })

const AnnotatedTool = pipe(
  Tool.make("annotated_tool", {
    description: "Annotated fixture tool",
    success: S.String
  }),
  (tool) => tool.annotate(Tool.Meta, { fixture: true })
)

/**
 * A declared failure that is an Error.
 *
 * @category errors
 */
class DeclaredErrorFailure extends S.TaggedError<DeclaredErrorFailure, { readonly brand: unique symbol }>(
  $I.id("DeclaredErrorFailure")
)("DeclaredErrorFailure", { message: S.String }, { description: "A declared failure that is an Error." }) {}

declare namespace DeclaredErrorFailure {
  /**
   * Encoded representation of {@link DeclaredErrorFailure}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DeclaredErrorFailure"
    readonly message: string
  }
}

/**
 * A handler defect the boundary scrubs.
 *
 * @category errors
 */
class FixtureHandlerDefect extends S.TaggedError<FixtureHandlerDefect, { readonly brand: unique symbol }>(
  $I.id("FixtureHandlerDefect")
)("FixtureHandlerDefect", {}, { description: "A handler defect the boundary scrubs." }) {}

declare namespace FixtureHandlerDefect {
  /**
   * Encoded representation of {@link FixtureHandlerDefect}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FixtureHandlerDefect"
  }
}

const DeclaredErrorTool = Tool.make("declared_error_tool", {
  failure: DeclaredErrorFailure,
  success: S.String
})

const RefinedFailureTool = Tool.make("refined_failure_tool", {
  failure: S.Int,
  parameters: S.Struct({ declared: S.Boolean }),
  success: S.String
})

const DieTool = Tool.make("die_tool", { success: S.String })

const InterruptTool = Tool.make("interrupt_tool", { success: S.String })

const LenientParamsTool = Tool.make("lenient_params_tool", {
  failure: S.Unknown,
  failureMode: "return",
  parameters: S.Struct({ count: S.Finite }),
  success: S.String
})

const VoidTool = Tool.make("void_tool", { success: S.Void })

const StrictTool = pipe(
  Tool.make("strict_tool", {
    parameters: S.Struct({ text: S.String }),
    success: S.String
  }),
  (tool) => tool.annotate(Tool.Strict, true)
)

const DynamicTool = Tool.dynamic("dynamic_tool", {
  parameters: { type: "object", properties: { q: { type: "string" } } },
  success: S.String
})

const FailureToolkit = Toolkit.make(
  DeclaredErrorTool,
  RefinedFailureTool,
  DieTool,
  InterruptTool,
  LenientParamsTool,
  VoidTool,
  StrictTool,
  DynamicTool
)

const FailureHandlersLive = FailureToolkit.toLayer({
  declared_error_tool: () => Effect.fail(DeclaredErrorFailure.make({ message: "declared refusal" })),
  die_tool: () => Effect.die(FixtureHandlerDefect.make({})),
  dynamic_tool: () => Effect.succeed("dynamic"),
  interrupt_tool: () => Effect.interrupt,
  lenient_params_tool: () => Effect.succeed("ok"),
  refined_failure_tool: (params: { readonly declared: boolean }) => Effect.fail(params.declared ? 42 : 1.5),
  strict_tool: (params: { readonly text: string }) => Effect.succeed(params.text),
  void_tool: () => Effect.void
})

const StrictDynamicTool = pipe(
  Tool.dynamic("strict_dynamic_tool", {
    parameters: { type: "object" },
    success: S.String
  }),
  (tool) => tool.annotate(Tool.Strict, true)
)

const StrictDynamicToolkit = Toolkit.make(StrictDynamicTool)

const StrictDynamicHandlersLive = StrictDynamicToolkit.toLayer({
  strict_dynamic_tool: () => Effect.succeed("never reached")
})

const FixtureToolkit = Toolkit.make(FixtureTool, ExpectedFailureTool, CallerTool, AnnotatedTool)

const RefToolkit = Toolkit.make(RefTool, EmptyParamsTool)

const sessionText = O.match({ onNone: () => "none", onSome: (session: string) => `${session}` })

const FixtureHandlersLive = FixtureToolkit.toLayer({
  caller_tool: Effect.fn("SanitizedToolkitTest.callerTool")(function* (): Effect.fn.Return<string> {
    const caller = yield* CurrentMcpCaller
    return O.match(caller, {
      onNone: () => "caller=none",
      onSome: (identity) => `client=${identity.clientId};session=${sessionText(identity.sessionId)}`
    })
  }),
  expected_failure_tool: () => Effect.fail(ExpectedFixtureFailure.make({ message: "expected refusal" })),
  annotated_tool: () => Effect.succeed("annotated"),
  fixture_tool: (params: { readonly secret: string }) => Effect.succeed(`ok:${params.secret}`)
})

const RefHandlersLive = RefToolkit.toLayer({
  empty_params_tool: () => Effect.succeed("ok"),
  ref_tool: (params: RefParameters) => Effect.succeed(`ok:${params.secret}`)
})

const withSessionClient = (clientId: number) =>
  Effect.provideService(McpSchema.McpServerClient, makeStubMcpClient(clientId))

const withSessionHeader = (sessionId: string) =>
  Effect.provideService(
    HttpServerRequest.HttpServerRequest,
    HttpServerRequest.fromWeb(
      new Request("http://localhost/mcp", { headers: R.singleton("mcp-session-id", sessionId), method: "POST" })
    )
  )

const isInvalidParams = S.is(McpSchema.InvalidParams)

const boundaryFailureText = "Tool call failed before producing a structured result."

const reportOf = (result: { readonly content: ReadonlyArray<unknown> }) =>
  firstText(result).pipe(Effect.flatMap(S.String.pipe(withJsonText).FromJson.decodeEffect))

const registeredTool = (lookup: { readonly server: McpServer.McpServer["Service"]; readonly name: string }) =>
  Effect.fromOption(A.findFirst(lookup.server.tools, (candidate) => candidate.tool.name === lookup.name))

const registrationLayer = sanitizedToolkit(FixtureToolkit).pipe(Layer.provide(FixtureHandlersLive))
const fullLayer = Layer.mergeAll(McpServer.McpServer.layer, registrationLayer, StubMcpClientLayer)
const refRegistrationLayer = sanitizedToolkit(RefToolkit).pipe(Layer.provide(RefHandlersLive))
const refFullLayer = Layer.mergeAll(McpServer.McpServer.layer, refRegistrationLayer, StubMcpClientLayer)
const failureRegistrationLayer = sanitizedToolkit(FailureToolkit).pipe(Layer.provide(FailureHandlersLive))
const failureFullLayer = Layer.mergeAll(McpServer.McpServer.layer, failureRegistrationLayer, StubMcpClientLayer)

describe("sanitizedToolkit", () => {
  it.layer(fullLayer, { timeout: "5 seconds" })("with the fixture toolkit registered via sanitizedToolkit", (it) => {
    it.effect(
      "suppresses raw tool parameters from span attributes on real McpServer dispatch, with no span wrap at the call site",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const { captured, tracer } = makeRecordingTracer()
        const server = yield* McpServer.McpServer

        const result = yield* Effect.withTracer(
          server
            .callTool({ name: "fixture_tool", arguments: { secret: "super-secret-value" } })
            .pipe(Effect.provideService(Toolkit.RecordToolArguments, true)),
          tracer
        )

        assert.isFalse(result.isError)

        assertNone(
          A.findFirst(captured, (entry) => entry.key === "parameters" || entry.key === "gen_ai.tool.call.arguments")
        )

        assertSome(
          A.findFirst(captured, (entry) => entry.key === "gen_ai.tool.name").pipe(O.map((entry) => entry.value)),
          "fixture_tool"
        )
      })
    )

    it.effect(
      "registers described tools with their wire description, _meta and outputSchema",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const entry = yield* registeredTool({ server, name: "annotated_tool" })

        assert.strictEqual(entry.tool.description, "Annotated fixture tool")
        assert.deepStrictEqual(entry.tool._meta, { fixture: true })
        assert.deepStrictEqual(entry.tool.outputSchema, { type: "string" })

        const result = yield* server.callTool({ name: "annotated_tool", arguments: {} })
        assert.isFalse(result.isError)
      })
    )

    it.effect(
      "still dispatches successfully and preserves the tool's real result",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const result = yield* server.callTool({ name: "fixture_tool", arguments: { secret: "value" } })

        assert.isFalse(result.isError)
        const text = yield* firstText(result)
        assert.strictEqual(text, '"ok:value"')
      })
    )

    it.effect(
      "keeps typed failures other than api_key_required classified as tool errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const result = yield* server.callTool({ name: "expected_failure_tool", arguments: {} })
        const json = yield* firstJson(result)
        const failure = yield* ExpectedFixtureFailure.decodeUnknownEffect(json)

        assert.isTrue(result.isError)
        assert.isUndefined(
          result.structuredContent,
          "a declared failure travels in content[].text; structuredContent must conform to outputSchema"
        )
        assert.strictEqual(failure.message, "expected refusal")
      })
    )

    it.effect(
      "invalid arguments surface as InvalidParams",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const error = yield* Effect.flip(server.callTool({ name: "fixture_tool", arguments: { secret: 1 } }))

        assert.isTrue(isInvalidParams(error), "parameter validation is a JSON-RPC error, no canned result")
      })
    )

    it.effect(
      "dispatches tools/call on a 2025 host through McpServerClient and reports no session id without an HTTP request",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const result = yield* server.callTool({ name: "caller_tool", arguments: {} }).pipe(withSessionClient(7))

        const report = yield* reportOf(result)
        assert.strictEqual(
          report,
          "client=7;session=none",
          "without an HTTP request there is no mcp-session-id header, yet the caller identity still exists"
        )
      })
    )

    it.effect(
      "surfaces the mcp-session-id header to the handler as the caller's session id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer

        const result = yield* server
          .callTool({ name: "caller_tool", arguments: {} })
          .pipe(withSessionHeader("session-under-test"), withSessionClient(11))

        const report = yield* reportOf(result)
        assert.strictEqual(
          report,
          "client=11;session=session-under-test",
          "the header is read from the request fiber, before dispatch swaps in the layer-build context"
        )
      })
    )

    it.effect(
      "treats an empty mcp-session-id header as absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer

        const result = yield* server
          .callTool({ name: "caller_tool", arguments: {} })
          .pipe(withSessionHeader(""), withSessionClient(13))

        const report = yield* reportOf(result)
        assert.strictEqual(
          report,
          "client=13;session=none",
          'keying run state on "" would merge every empty-header caller into one run'
        )
      })
    )
  })

  it.layer(refFullLayer, { timeout: "5 seconds" })(
    "with a named schema parameter toolkit registered via sanitizedToolkit",
    (it) => {
      it.effect(
        "inlines a ref-backed input schema to an object root for strict MCP clients",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const registered = yield* registeredTool({ server, name: "ref_tool" })
          const inputSchema = registered.tool.inputSchema

          assert.propertyVal(
            inputSchema,
            "type",
            "object",
            "the root is the object itself; the definition stays in $defs"
          )
          assert.notProperty(inputSchema, "$ref")
          assert.nestedProperty(inputSchema, "properties.secret")
        })
      )

      it.effect(
        "adds a top-level object type to a no-argument tool's input schema",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const registered = yield* registeredTool({ server, name: "empty_params_tool" })

          assert.propertyVal(
            registered.tool.inputSchema,
            "type",
            "object",
            "an empty parameter class renders as anyOf [object, array]; registration validates a top-level type"
          )
        })
      )
    }
  )

  it.layer(failureFullLayer, { timeout: "5 seconds" })(
    "with the failure-classification toolkit registered via sanitizedToolkit",
    (it) => {
      it.effect(
        "answers a declared Error failure with its message",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const result = yield* server.callTool({ name: "declared_error_tool", arguments: {} })

          assert.isTrue(result.isError)
          const text = yield* firstText(result)
          assert.strictEqual(
            text,
            "declared refusal",
            "an Error failure answers with its message, not its encoded payload"
          )
        })
      )

      it.effect(
        "encodes a declared non-Error failure and scrubs an undeclared one",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const declared = yield* server.callTool({
            arguments: { declared: true },
            name: "refined_failure_tool"
          })

          assert.isTrue(declared.isError)
          const json = yield* firstJson(declared)
          assert.strictEqual(json, 42)

          const undeclared = yield* server.callTool({
            arguments: { declared: false },
            name: "refined_failure_tool"
          })

          assert.isTrue(undeclared.isError)
          const text = yield* firstText(undeclared)
          assert.strictEqual(
            text,
            boundaryFailureText,
            "1.5 types as the declared failure but fails S.Int, so it is scrubbed to the boundary text"
          )
        })
      )

      it.effect(
        "scrubs a handler defect to the boundary text",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const result = yield* server.callTool({ name: "die_tool", arguments: {} })

          assert.isTrue(result.isError)
          const text = yield* firstText(result)
          assert.strictEqual(text, boundaryFailureText)
        })
      )

      it.effect(
        "propagates interruption instead of logging, reporting or answering it as a tool failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const exit = yield* Effect.exit(server.callTool({ name: "interrupt_tool", arguments: {} }))

          assert.isTrue(Exit.match(exit, { onSuccess: () => false, onFailure: Cause.hasInterruptsOnly }))
        })
      )

      it.effect(
        "classifies a returned parameter failure as InvalidParams",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const error = yield* Effect.flip(
            server.callTool({ arguments: { count: "not-a-number" }, name: "lenient_params_tool" })
          )

          assert.isTrue(
            isInvalidParams(error),
            'under failureMode "return" the non-handler origin, not the envelope, decides the classification'
          )
        })
      )

      it.effect(
        "answers a void-result tool with no content and no structured content",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const result = yield* server.callTool({ name: "void_tool", arguments: {} })

          assert.isFalse(result.isError)
          assert.deepStrictEqual(result.content, [])
          assert.isUndefined(result.structuredContent)
        })
      )

      it.effect(
        "rejects excess properties for a strict tool and advertises no additional properties",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const accepted = yield* server.callTool({ arguments: { text: "hi" }, name: "strict_tool" })
          assert.isFalse(accepted.isError)

          const error = yield* Effect.flip(
            server.callTool({ arguments: { extra: true, text: "hi" }, name: "strict_tool" })
          )
          assert.isTrue(isInvalidParams(error))
        })
      )

      it.effect(
        "registers a dynamic tool's raw JSON Schema verbatim",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          unknown,
          McpServer.McpServer | McpSchema.McpServerClient
        > {
          const server = yield* McpServer.McpServer
          const registered = yield* registeredTool({ server, name: "dynamic_tool" })

          assert.deepStrictEqual(
            registered.tool.inputSchema,
            {
              type: "object",
              properties: { q: { type: "string" } }
            },
            "a dynamic tool's schema is the host's own document, never re-rendered"
          )

          const result = yield* server.callTool({ arguments: { q: "hi" }, name: "dynamic_tool" })
          assert.isFalse(result.isError)
        })
      )
    }
  )

  it.effect(
    "refuses to register a strict dynamic tool",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const exit = yield* sanitizedToolkit(StrictDynamicToolkit).pipe(
        Layer.provide(StrictDynamicHandlersLive),
        Layer.provide(McpServer.McpServer.layer),
        Layer.build,
        Effect.exit
      )

      Exit.match(exit, {
        onSuccess: () => assert.fail("a strict dynamic tool must fail the layer build"),
        onFailure: (cause) => {
          const defect = Cause.squash(cause)
          assert.isTrue(StrictDynamicToolRefused.is(defect))
          assert.propertyVal(
            defect,
            "message",
            "sanitizedToolkit cannot strictly validate the raw JSON Schema for tool 'strict_dynamic_tool'; use an Effect Schema instead"
          )
          assert.include(
            Cause.pretty(cause),
            "strict_dynamic_tool",
            "strictness is a decode option with nothing to apply to, so the layer build fails"
          )
        }
      })
    })
  )

  it.layer(layerConformanceHttp(fixtureHost), { timeout: "5 seconds" })(
    "on a 2026-only host over streamable HTTP",
    (it) => {
      it.effect(
        "dispatches tools/call on a 2026-only host with McpRequestContext and no McpServerClient",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConformanceHttp | Scope.Scope> {
          const { rpc } = yield* connectHttp()
          const result = yield* rpc["tools/call"]({ name: "caller_report", arguments: {} })

          assert.notStrictEqual(result.isError, true)
          const report = yield* reportOf(result)
          assert.match(
            report,
            /^client=\d+;session=none$/u,
            "the stateless transport yields a per-POST client id and never a session"
          )
        })
      )
    }
  )
})

/**
 * The reply of the template literal tool, as far as the test reads it.
 *
 * @category models
 */
class TemplateLiteralReply extends S.Opaque<TemplateLiteralReply, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.NonEmptyArray(S.Struct({ text: S.String })).pipe(
      S.annotateKey({ description: "The reply's content, the first holding the JSON of the value." })
    )
  }).pipe(
    $I.annotate("TemplateLiteralReply", {
      description: "The reply of the template literal tool, as far as the test reads it."
    })
  )
) {}

declare namespace TemplateLiteralReply {
  /**
   * Encoded representation of {@link TemplateLiteralReply}.
   *
   * @category models
   */
  export interface Encoded {
    readonly content: readonly [{ readonly text: string }, ...ReadonlyArray<{ readonly text: string }>]
  }
}

describe("named template literal tool schemas", () => {
  const identifier = S.TemplateLiteral([
    "item:",
    S.Union([S.Literal("A"), S.Literal("B")]).pipe(
      $I.annotate("TemplatePrefix", { description: "The prefix fragment of a template id." })
    ),
    ":",
    S.String.pipe($I.annotate("TemplateTail", { description: "The tail fragment of a template id." }))
  ])
  const tool = Tool.make("template_literal_tool", {
    parameters: S.Struct({ id: identifier }),
    success: S.Struct({ id: identifier })
  })
  const toolkit = Toolkit.make(tool)
  const handlers = toolkit.toLayer({
    template_literal_tool: ({ id }) => Effect.succeed({ id })
  })
  const layer = Layer.mergeAll(
    McpServer.McpServer.layer,
    sanitizedToolkit(toolkit).pipe(Layer.provide(handlers)),
    StubMcpClientLayer
  )
  it.layer(layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "registers named scalar/union fragments in both schemas and retains runtime validation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, McpServer.McpServer | McpSchema.McpServerClient> {
        const server = yield* McpServer.McpServer
        const result = yield* server.callTool({ name: "template_literal_tool", arguments: { id: "item:A:42" } })
        const decoded = yield* S.decodeUnknownEffect(TemplateLiteralReply)(result)
        const value = yield* S.Struct({ id: identifier })
          .pipe(withJsonText)
          .FromJson.decodeEffect(A.headNonEmpty(decoded.content).text)
        assert.strictEqual(value.id, "item:A:42")
        const failed = yield* Effect.isFailure(
          server.callTool({ name: "template_literal_tool", arguments: { id: "other:A:42" } })
        )
        assert.isTrue(failed)
      })
    )
  })
})
