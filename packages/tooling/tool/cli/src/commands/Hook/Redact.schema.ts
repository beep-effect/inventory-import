/**
 * The tool output Claude Code hands its PostToolUse hook, the secret shapes the redaction hook replaces, and the
 * answer that swaps the output the model reads.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A provider's token format the output hook redacts
 *
 * **Details**
 *
 * Each shape is a published token format with a fixed prefix or frame, chosen so that a receipt's reference,
 * length, four-character prefix and hash never match.
 *
 * @see {@link SecretShape.Encoded} for the input alternatives including `"PrivateKey"` and `"GitHubToken"`
 * @category models
 */
export const SecretShape = LiteralKit([
  "PrivateKey",
  "GitHubToken",
  "OnePasswordToken",
  "ApiKey",
  "StripeKey",
  "AwsAccessKey",
  "SlackToken",
  "GoogleApiKey",
  "Jwt",
  "OtpEnrollment"
]).pipe($I.annotate("SecretShape", { description: "A provider's token format the output hook redacts" }))

export type SecretShape = typeof SecretShape.Type

export declare namespace SecretShape {
  /**
   * `SecretShape` encodes as its own name.
   *
   * @see {@link SecretShape} for the schema that distinguishes the cases including `"PrivateKey"` and `"GitHubToken"`
   * @category models
   */
  export type Encoded =
    | "PrivateKey"
    | "GitHubToken"
    | "OnePasswordToken"
    | "ApiKey"
    | "StripeKey"
    | "AwsAccessKey"
    | "SlackToken"
    | "GoogleApiKey"
    | "Jwt"
    | "OtpEnrollment"
}

/**
 * The part of a PostToolUse payload the redaction hook reads
 *
 * @see {@link ToolOutputPayload.Encoded} for the `tool_response` field
 * @category models
 */
export class ToolOutputPayload extends S.Opaque<ToolOutputPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_response: S.Unknown.annotateKey({ description: "The tool's output, in the tool's own shape" })
  }).pipe(
    $I.annotate("ToolOutputPayload", { description: "The part of a PostToolUse payload the redaction hook reads" })
  )
) {}

export declare namespace ToolOutputPayload {
  /**
   * The payload as Claude Code writes it on standard input.
   *
   * @see {@link ToolOutputPayload} for the schema that checks the `tool_response` field
   * @category models
   */
  export interface Encoded {
    readonly tool_response: unknown
  }
}

/**
 * The hook answer that replaces the output the model reads
 *
 * @see {@link RedactedToolOutput.Encoded} for the `hookSpecificOutput` field
 * @category models
 */
export class RedactedToolOutput extends S.Opaque<RedactedToolOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    hookSpecificOutput: S.Struct({
      // literal-case: Claude Code names this hook event.
      hookEventName: S.tag("PostToolUse").annotateKey({ description: "The hook event this answers" }),
      updatedToolOutput: S.Unknown.annotateKey({ description: "The output in its own shape, secrets replaced" }),
      additionalContext: S.String.annotateKey({ description: "The sentence that tells the model what was replaced" })
    }).annotateKey({ description: "What Claude Code applies to this tool call" })
  }).pipe(
    $I.annotate("RedactedToolOutput", { description: "The hook answer that replaces the output the model reads" })
  )
) {}

export declare namespace RedactedToolOutput {
  /**
   * The answer as Claude Code reads it on standard output.
   *
   * @see {@link RedactedToolOutput} for the schema that checks the `hookSpecificOutput` field
   * @category models
   */
  export interface Encoded {
    readonly hookSpecificOutput: {
      readonly hookEventName: "PostToolUse"
      readonly updatedToolOutput: unknown
      readonly additionalContext: string
    }
  }
}
