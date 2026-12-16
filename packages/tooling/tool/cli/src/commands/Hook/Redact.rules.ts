/**
 * Replaces secret-shaped text anywhere in a tool's output and builds the PostToolUse answer. A hygiene backstop:
 * an agent with vault access can still read a secret through its authorized route.
 *
 * **Gotchas**
 *
 * A failed tool call reaches PostToolUseFailure, whose answer cannot replace output, so the output of a command
 * that exits non-zero reaches the model unredacted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { SecretShape } from "./Redact.schema.ts"
import { RedactedToolOutput, ToolOutputPayload } from "./Redact.schema.ts"

/**
 * Each secret shape with its pattern, in the order they are applied: a whole private key block first, so a token
 * inside it is counted once.
 *
 * @category constants
 */
export const secretPatterns: ReadonlyArray<readonly [SecretShape, RegExp]> = [
  ["PrivateKey", /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gu],
  ["GitHubToken", /\b(?:gh[pousr]_[A-Za-z0-9]{36,251}|github_pat_[A-Za-z0-9_]{22,250})\b/gu],
  ["OnePasswordToken", /\bops_[A-Za-z0-9_-]{40,}/gu],
  ["ApiKey", /\bsk-[A-Za-z0-9_-]{32,}/gu],
  ["StripeKey", /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/gu],
  ["AwsAccessKey", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/gu],
  ["SlackToken", /\bxox[abposr]-[A-Za-z0-9-]{10,}/gu],
  ["GoogleApiKey", /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/gu],
  ["Jwt", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gu],
  ["OtpEnrollment", /otpauth:\/\/[^\s"'<>]+/gu]
]

/**
 * A text with every secret shape replaced by `[redacted <shape>]`, and the shapes found, one per replacement.
 *
 * @category combinators
 */
export const redactText = (text: string): readonly [string, ReadonlyArray<SecretShape>] =>
  A.reduce(
    secretPatterns,
    [text, A.empty<SecretShape>()] as const,
    ([current, found], [shape, pattern]): readonly [string, ReadonlyArray<SecretShape>] => {
      const hits = A.fromIterable(Str.matchAll(pattern)(current)).length
      return hits === 0
        ? [current, found]
        : [Str.replace(pattern, `[redacted ${shape}]`)(current), A.appendAll(found, A.replicate(shape, hits))]
    }
  )

/**
 * A JSON value with every string redacted, in the same shape, and the shapes found.
 *
 * @category combinators
 */
export const redactValue = (value: unknown): readonly [unknown, ReadonlyArray<SecretShape>] => {
  if (P.isString(value)) return redactText(value)
  if (A.isArray(value)) {
    const parts = A.map(value, redactValue)
    return [A.map(parts, ([part]) => part), A.flatMap(parts, ([, found]) => found)]
  }
  if (P.isObject(value)) {
    const parts = R.map(value, redactValue)
    return [R.map(parts, ([part]) => part), A.flatMap(R.values(parts), ([, found]) => found)]
  }
  return [value, A.empty()]
}

const Payload = S.fromJsonString(ToolOutputPayload).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

const Answer = S.fromJsonString(RedactedToolOutput).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * The answer to print for a PostToolUse payload: nothing when its output holds no secret shape or the payload
 * cannot be read, since the hook never stops a tool call.
 *
 * @category programs
 */
export const redactedAnswer = (payload: string): Effect.Effect<O.Option<string>> =>
  Payload.decodeEffect(payload).pipe(
    Effect.flatMap(({ tool_response }) => {
      const [updated, found] = redactValue(tool_response)
      return A.match(found, {
        onEmpty: () => Effect.succeed(O.none<string>()),
        onNonEmpty: (shapes) =>
          Answer.encodeEffect(
            RedactedToolOutput.make({
              hookSpecificOutput: {
                hookEventName: "PostToolUse",
                updatedToolOutput: updated,
                additionalContext: `The output hook replaced ${shapes.length} secret-shaped ${shapes.length === 1 ? "value" : "values"} (${A.join(A.dedupe(shapes), ", ")}) with [redacted <shape>] before you read it.`
              }
            })
          ).pipe(Effect.asSome)
      })
    }),
    Effect.orElseSucceed(() => O.none<string>())
  )
