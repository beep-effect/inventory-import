import { it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { Retry, TRANSIENT_PATTERNS } from "@beep/commands/Retry"
import { CommandFailedError, CommandFailureKind } from "@beep/commands/Run"
import { withStatics } from "@beep/schema/SchemaUtils"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const UpperCaseText = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

it.effect.prop(
  "every network marker is transient in either stream but cannot make a timeout retryable",
  [Arbitrary.schema(S.String)],
  ([context]) =>
    Effect.forEach(
      TRANSIENT_PATTERNS,
      (pattern) =>
        Effect.forEach(
          [false, true],
          Effect.fnUntraced(function* (inStdout: boolean): Effect.fn.Return<void, S.SchemaError> {
            const shouted = yield* UpperCaseText.decodeEffect(pattern)
            const text = `${context}\n${shouted}`
            const error = CommandFailedError.make({
              kind: CommandFailureKind.Enum.NonZero,
              command: "tool",
              args: [],
              ...(inStdout ? { stdout: text } : { stderr: text })
            })
            const timedOut = CommandFailedError.make({
              kind: CommandFailureKind.Enum.Timeout,
              command: "tool",
              args: [],
              ...(inStdout ? { stdout: text } : { stderr: text })
            })
            assertTrue(Retry.isTransient(error))
            assertTrue(Retry.transient().while(error))
            assertFalse(Retry.transient({ also: [pattern] }).while(timedOut))
          }),
          { concurrency: 1, discard: true }
        ),
      { concurrency: 1, discard: true }
    ),
  runs
)
