/**
 * Shared fixture host for the kit's own client, caller and conformance tests:
 * a small toolkit registered through `sanitizedToolkit`, one titled prompt,
 * and the descriptor the conformance runner consumes.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { ApiKeyRequiredFailure, apiKeyRequiredFailure } from "@beep/mcp-kit/ApiKeyRequired"
import { CurrentMcpCaller, CurrentMcpDispatchAnchor } from "@beep/mcp-kit/McpCaller"
import { sanitizedToolkit } from "@beep/mcp-kit/SanitizedSpan"
import { SourceAuthRegistration, resolveSourceCredential } from "@beep/mcp-kit/SourceAuth"
import type { ConformanceHost } from "@beep/mcp-kit/test/ConformanceTestKit"

import { $I } from "../../src/internal/identity.ts"

/**
 * The fixture's config could not be read.
 *
 * **Details**
 *
 * This failure indicates a defect in the fixture.
 *
 * @see {@link FixtureConfigUnreadable.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class FixtureConfigUnreadable extends S.TaggedError<FixtureConfigUnreadable, { readonly brand: unique symbol }>(
  $I.id("FixtureConfigUnreadable")
)("FixtureConfigUnreadable", { cause: S.Unknown }, { description: "The fixture's config could not be read." }) {}

export declare namespace FixtureConfigUnreadable {
  /**
   * Encoded representation of {@link FixtureConfigUnreadable}.
   *
   * @see {@link FixtureConfigUnreadable} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FixtureConfigUnreadable"
    readonly cause: unknown
  }
}

/**
 * The soft-gated source the fixture's degrading tool reads.
 *
 * @category constants
 */
export const softRegistration = SourceAuthRegistration.make({
  name: "Soft Fixture Source",
  envVar: "MCP_KIT_TEST_SOFT_KEY",
  gate: "soft"
})

/**
 * Parameters of the echo tool.
 *
 * @see {@link EchoParameters.Encoded} for the `text` field
 * @category models
 */
export class EchoParameters extends S.Opaque<EchoParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Text to echo back." }))
  }).pipe($I.annotate("EchoParameters", { description: "Parameters of the echo tool." }))
) {}

export declare namespace EchoParameters {
  /**
   * Encoded representation of {@link EchoParameters}.
   *
   * @see {@link EchoParameters} for the schema that checks the `text` field
   * @category models
   */
  export interface Encoded {
    readonly text: string
  }
}

/**
 * Result of the echo tool.
 *
 * @see {@link EchoResult.Encoded} for the `echoed` field
 * @category models
 */
export class EchoResult extends S.Opaque<EchoResult, { readonly brand: unique symbol }>()(
  S.Struct({
    echoed: S.String.pipe(S.annotateKey({ description: "The text echoed back." }))
  }).pipe($I.annotate("EchoResult", { description: "Result of the echo tool." }))
) {}

export declare namespace EchoResult {
  /**
   * Encoded representation of {@link EchoResult}.
   *
   * @see {@link EchoResult} for the schema that checks the `echoed` field
   * @category models
   */
  export interface Encoded {
    readonly echoed: string
  }
}

/**
 * Echoes the given text back.
 *
 * @category constants
 */
export const EchoTool = pipe(
  Tool.make("echo", {
    description: "Echo the given text back.",
    parameters: EchoParameters,
    success: EchoResult
  }),
  (tool) => tool.annotate(Tool.Title, "Echo")
)

/**
 * Reports the caller identity the dispatch provided.
 *
 * @category constants
 */
export const CallerReportTool = Tool.make("caller_report", {
  description: "Report the caller identity the dispatch provided.",
  success: S.String
})

/**
 * Reports the dispatch anchor the dispatch provided.
 *
 * @category constants
 */
export const AnchorReportTool = Tool.make("anchor_report", {
  description: "Report the dispatch anchor the dispatch provided.",
  success: S.String
})

/**
 * Soft-gated tool that degrades at call time.
 *
 * @category constants
 */
export const SoftSourceTool = Tool.make("soft_source_tool", {
  description: "Fixture soft-gated tool that degrades at call time.",
  failure: ApiKeyRequiredFailure,
  failureMode: "return",
  success: S.String
})

/**
 * The fixture's toolkit.
 *
 * @category constants
 */
export const FixtureToolkit = Toolkit.make(EchoTool, CallerReportTool, AnchorReportTool, SoftSourceTool)

const sessionText = O.match({ onNone: () => "none", onSome: (session: string) => `${session}` })

/**
 * Handlers of the fixture's toolkit.
 *
 * @category layers
 */
export const FixtureHandlersLive = FixtureToolkit.toLayer({
  echo: (params: EchoParameters) => Effect.succeed(EchoResult.make({ echoed: params.text })),
  caller_report: Effect.fn("FixtureHost.callerReport")(function* (): Effect.fn.Return<string> {
    const caller = yield* CurrentMcpCaller
    return O.match(caller, {
      onNone: () => "caller=none",
      onSome: (identity) => `client=${identity.clientId};session=${sessionText(identity.sessionId)}`
    })
  }),
  anchor_report: Effect.fn("FixtureHost.anchorReport")(function* (): Effect.fn.Return<string> {
    const anchor = yield* CurrentMcpDispatchAnchor
    return O.match(anchor, { onNone: () => "anchor=none", onSome: (value) => `${value}` })
  }),
  soft_source_tool: Effect.fn("FixtureHost.softSourceTool")(function* (): Effect.fn.Return<
    string,
    ApiKeyRequiredFailure
  > {
    const credential = yield* resolveSourceCredential(softRegistration).pipe(
      Effect.catch((cause) => Effect.die(FixtureConfigUnreadable.make({ cause })))
    )
    return yield* O.match(credential, {
      onNone: () => Effect.fail(apiKeyRequiredFailure({ registration: softRegistration, tool: "soft_source_tool" })),
      onSome: () => Effect.succeed("ok")
    })
  })
})

/**
 * Name of the fixture's prompt.
 *
 * @category constants
 */
export const FIXTURE_PROMPT_NAME = "fixture_prompt" as const

/**
 * Title of the fixture's prompt.
 *
 * @category constants
 */
export const FIXTURE_PROMPT_TITLE = "Fixture Prompt"

/**
 * Instructions the fixture host advertises.
 *
 * @category constants
 */
export const FIXTURE_INSTRUCTIONS = "Fixture host for the kit conformance port."

/**
 * A prompt with a title, for the discovery arms.
 *
 * @category layers
 */
export const FixturePromptLive = McpServer.prompt({
  name: FIXTURE_PROMPT_NAME,
  title: FIXTURE_PROMPT_TITLE,
  description: "A prompt with a title, for the discovery arms.",
  content: () => Effect.succeed("Say hello.")
})

/**
 * Registrations only: toolkit plus prompt. Compose with a transport layer
 * (`McpServer.layerHttp` or `layerStdio`) or with `McpServer.McpServer.layer`.
 *
 * @category layers
 */
export const FixtureRegistrationsLive: Layer.Layer<never, never, McpServer.McpServer> = Layer.merge(
  FixtureToolkit.pipe(sanitizedToolkit, Layer.provide(FixtureHandlersLive)),
  FixturePromptLive
)

/**
 * The fixture host as the conformance runner reads it.
 *
 * @category constants
 */
export const fixtureHost: ConformanceHost<never> = {
  name: "mcp-kit-fixture",
  version: "0.0.0",
  instructions: FIXTURE_INSTRUCTIONS,
  registrations: FixtureRegistrationsLive,
  tool: { name: "echo", arguments: { text: "hi" }, invalidArguments: { text: 1 } },
  prompt: { name: FIXTURE_PROMPT_NAME, title: FIXTURE_PROMPT_TITLE }
}
