import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as TestConsole from "effect/testing/TestConsole"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { ActionLogger } from "@beep/github-actions/ActionLogger"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

it.layer(
  Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
  { timeout: "30 seconds" }
)((it) => {
  it.effect.prop(
    "plain-message formatting is idempotent after command neutralization",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([message]): Effect.fn.Return<void, unknown, ActionLogger> {
      const before = (yield* TestConsole.logLines).length
      const now1 = yield* DateTime.now
      const date = DateTime.toDateUtc(now1)
      yield* Effect.withFiber((fiber) =>
        Effect.sync(() => ActionLogger.logger.log({ fiber, logLevel: "Info", message, cause: Cause.empty, date }))
      )
      const once = (yield* TestConsole.logLines)[before]
      assert.isDefined(once)
      yield* Effect.withFiber((fiber) =>
        Effect.sync(() => ActionLogger.logger.log({ fiber, logLevel: "Info", message: once, cause: Cause.empty, date }))
      )
      assert.strictEqual((yield* TestConsole.logLines)[before + 1], once)
    }),
    runs
  )

  it.effect.prop(
    "buffering preserves a failed transcript and discards a successful transcript",
    [Arbitrary.schema(S.Int)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, ActionLogger> {
      const logger = yield* ActionLogger
      const before = yield* TestConsole.logLines
      const withBuffer2 = yield* logger.withBuffer("success", Effect.as(Effect.logInfo(value), value), {
        onSuccess: "Discard"
      })
      assert.strictEqual(withBuffer2, value)
      const logLines3 = yield* TestConsole.logLines
      assert.deepStrictEqual(logLines3, before)
      const flip4 = yield* Effect.flip(
        logger.withBuffer("failure", Effect.andThen(Effect.logInfo(value), Effect.fail(value)), {
          onSuccess: "Discard"
        })
      )
      assert.strictEqual(flip4, value)
      const after = yield* TestConsole.logLines
      assert.deepStrictEqual(A.drop(after, before.length), [
        '--- Buffered output for "failure" ---',
        // `String` drops the sign of negative zero, and the log keeps it.
        Object.is(value, -0) ? "-0" : String(value),
        '--- End buffered output for "failure" ---'
      ])
    }),
    runs
  )
})
