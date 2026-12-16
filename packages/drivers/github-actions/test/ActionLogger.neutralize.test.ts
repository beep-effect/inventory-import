import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { ActionLogger } from "@beep/github-actions/ActionLogger"
import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { WorkflowCommand } from "@beep/github-commands/WorkflowCommand"
import { UnknownValue } from "@beep/schema/Wire"

import { commandLines, isCommand } from "./support/runnerCommands.ts"

const quoted = (value: unknown): string =>
  UnknownValue.FromJson.encodeResult(value).pipe(
    Result.mapError((error) => error.message),
    Result.merge
  )

const ZWSP = String.fromCodePoint(0x200b)

const lines = Effect.map(TestConsole.logLines, (captured) => A.map(captured, String))

const HOSTILE = [
  "ok\n::add-mask::x",
  "prefix ##[error]y",
  "a\r::error::cr",
  "b\u0085::warning::nel",
  "c\r\n  ##[stop-commands]tok",
  "::notice::leading",
  "fine ## heading"
]

const logged = Effect.fn("logged")(function* <A, E>(
  program: Effect.Effect<A, E>
): Effect.fn.Return<ReadonlyArray<string>, E> {
  yield* program
  return yield* lines
})

describe("ActionLogger neutralizes the plain text it writes", () => {
  it("the oracle flags real commands and a mid-line legacy form (positive controls)", () => {
    for (const real of ["::error::x", "::group::y", "prefix ##[error]y"]) assert.isTrue(isCommand(real), real)
    assert.isFalse(isCommand("fine ## heading"))
  })

  for (const text of HOSTILE) {
    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        `Effect.logInfo(${quoted(text)}) reaches stdout with no command line`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const captured = yield* logged(Effect.logInfo(text))
          assert.deepStrictEqual(commandLines(A.join(captured, "\n")), [], quoted(captured))
          assert.isAbove(captured.length, 0)
        })
      )
    })
  }

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "the text is kept: only zero-width spaces are added",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const captured = yield* logged(Effect.logInfo("ok\n::add-mask::x"))
        assert.strictEqual(pipe(captured, A.join("\n"), Str.replaceAll(ZWSP, "")), "ok\n::add-mask::x")
        assert.include(A.join(captured, "\n"), ZWSP)
      })
    )
  })

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "an ordinary line, and a bare ##, are untouched",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const logged1 = yield* logged(Effect.logInfo("hello", 3))
        assert.deepStrictEqual(logged1, ["hello 3"])
      })
    )
  })

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a markdown heading is not a command",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const logged2 = yield* logged(Effect.logInfo("## Heading"))
        assert.deepStrictEqual(logged2, ["## Heading"])
      })
    )
  })

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a hostile Error-level message is still ONE real ::error:: command, its data escaped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const captured = yield* logged(Effect.logError("x\n::error::y ##[stop-commands]z"))
        assert.strictEqual(captured.length, 1)
        const first = yield* Effect.fromOption(A.head(captured))
        assert.match(first, /^::error::x%0A::error::y /)
        assert.isTrue(isCommand(first), "the real command is a command: this layer must not defang it")
        assert.deepStrictEqual(captured, [WorkflowCommand.error("x\n::error::y ##[stop-commands]z")])
      })
    )
  })

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a warning is still a real ::warning:: command",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const logged3 = yield* logged(Effect.logWarning("careful"))
        assert.deepStrictEqual(logged3, [WorkflowCommand.warning("careful")])
      })
    )
  })

  it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
    it.effect(
      "a debug line is still a real ::debug:: command",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const debug = yield* logged(
          Effect.logDebug("noisy").pipe(Effect.provideService(References.MinimumLogLevel, "All"))
        )
        assert.deepStrictEqual(debug, [WorkflowCommand.debug("noisy")])
      })
    )
  })

  it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })((it) => {
    it.effect(
      "group and notice are still real commands through ActionLogger",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
        const logger = yield* ActionLogger
        yield* logger.group("install", Effect.void)
        yield* logger.notice("looks odd", { file: "src/a.ts", startLine: 12 })
        const captured = yield* lines
        assert.deepStrictEqual(captured, [
          WorkflowCommand.group("install"),
          WorkflowCommand.endGroup(),
          WorkflowCommand.notice("looks odd", { file: "src/a.ts", startLine: 12 })
        ])
        assert.strictEqual(commandLines(A.join(captured, "\n")).length, 3)
      })
    )
  })
})

describe("the buffered transcript and the step line are neutralized too", () => {
  it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })((it) => {
    it.effect(
      "a flushed transcript, its header with the label, and its entries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
        const logger = yield* ActionLogger
        yield* Effect.flip(
          logger.withBuffer(
            "step ##[error]label",
            Effect.andThen(Effect.logInfo("resolving\n::add-mask::secret"), Effect.fail("boom"))
          )
        )
        const captured = yield* lines
        assert.isAbove(captured.length, 2)
        assert.deepStrictEqual(commandLines(A.join(captured, "\n")), [])
        assert.include(pipe(captured, A.join("\n"), Str.replaceAll(ZWSP, "")), "resolving\n::add-mask::secret")
      })
    )
  })

  it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })((it) => {
    it.effect(
      "withStep's failure line carries a hostile step name safely",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
        const logger = yield* ActionLogger
        yield* Effect.flip(logger.withStep("name\n::error::x ##[add-mask]y", Effect.fail("boom")))
        const captured = yield* lines
        assert.deepStrictEqual(commandLines(A.join(captured, "\n")), [], quoted(captured))
      })
    )
  })
})

describe("a detached worker's setFailed degrades to a neutralized plain line", () => {
  it.layer(ActionOutputs.layerDetached, { timeout: "30 seconds" })((it) => {
    it.effect(
      "the message cannot start a command or hold ##[",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
        const outputs = yield* ActionOutputs
        yield* outputs.setFailed("bad\n::error::x ##[stop-commands]y")
        const errorLines4 = yield* TestConsole.errorLines
        const errors = A.map(errorLines4, String)
        assert.deepStrictEqual(commandLines(A.join(errors, "\n")), [], quoted(errors))
        assert.isAbove(errors.length, 0)
      })
    )
  })
})
