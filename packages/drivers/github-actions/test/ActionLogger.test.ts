import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import {
  ActionLogger,
  BufferSuccessPolicy,
  WithBufferOptions,
  WithStepOptions
} from "@beep/github-actions/ActionLogger"
import type { AnnotationProperties } from "@beep/github-commands/WorkflowCommand"

import { fcRuns } from "./support/fcRuns.ts"

const lines = Effect.map(TestConsole.logLines, (captured) => A.map(captured, String))

const indexOfLine: {
  (captured: ReadonlyArray<string>, text: string): O.Option<number>
  (text: string): (captured: ReadonlyArray<string>) => O.Option<number>
} = dual(2, (captured: ReadonlyArray<string>, text: string): O.Option<number> =>
  A.findFirstIndex(captured, Str.includes(text))
)

const bufferedFor: {
  (label: string, captured: ReadonlyArray<string>): ReadonlyArray<string>
  (captured: ReadonlyArray<string>): (label: string) => ReadonlyArray<string>
} = dual(2, (label: string, captured: ReadonlyArray<string>): ReadonlyArray<string> =>
  O.match(
    O.all([
      indexOfLine(captured, `Buffered output for "${label}"`),
      indexOfLine(captured, `End buffered output for "${label}"`)
    ]),
    {
      onNone: () => [],
      onSome: ([start, end]) => pipe(captured, A.take(end), A.drop(start + 1))
    }
  )
)

describe("ActionLogger", () => {
  describe("options contracts", () => {
    it.effect(
      "WithBufferOptions decodes plain objects, defaults an omitted policy to Flush and keeps Flush/Discard",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const omitted: WithBufferOptions.Encoded = {}
        const value1 = yield* S.decodeEffect(WithBufferOptions)(omitted)
        assert.deepStrictEqual(value1, WithBufferOptions.make({}))
        const value2 = yield* S.encodeEffect(WithBufferOptions)(WithBufferOptions.make(omitted))
        assert.deepStrictEqual(
          value2,
          { onSuccess: "Flush" },
          "The decoded side always carries the policy, so it encodes back spelled out."
        )
        for (const onSuccess of BufferSuccessPolicy.literals) {
          const options: WithBufferOptions.Encoded = { onSuccess }
          const value3 = yield* S.decodeEffect(WithBufferOptions)(options)
          assert.deepStrictEqual(value3, options)
        }
        assert.isFalse(S.is(WithBufferOptions)({ onSuccess: undefined }))
        assert.isFalse(S.is(WithBufferOptions)({ onSuccess: "ignore" }))
        assert.isFalse(S.is(WithBufferOptions)({ onSuccess: null }))
      })
    )

    it.effect(
      "WithStepOptions decodes plain objects, an omitted summary to none and empty strings to some",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const omitted: WithStepOptions.Encoded = {}
        const value4 = yield* S.decodeEffect(WithStepOptions)(omitted)
        assert.deepStrictEqual(value4, WithStepOptions.make({}))
        const value5 = yield* S.encodeEffect(WithStepOptions)(WithStepOptions.make({}))
        assert.deepStrictEqual(value5, {})
        for (const summary of ["", "Published"]) {
          const options: WithStepOptions.Encoded = { summary }
          const value6 = yield* S.decodeEffect(WithStepOptions)(options)
          assert.deepStrictEqual(value6, WithStepOptions.make({ summary: O.some(summary) }))
          const encoded6 = yield* S.encodeEffect(WithStepOptions)(value6)
          assert.deepStrictEqual(encoded6, options)
        }
        assert.isFalse(S.is(WithStepOptions)({ summary: undefined }))
        assert.isFalse(S.is(WithStepOptions)({ summary: 7 }))
        assert.isFalse(S.is(WithStepOptions)({ summary: null }))
      })
    )
  })

  describe("groups", () => {
    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "brackets the effect with ::group:: and ::endgroup::",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            const value = yield* logger.group("install", Effect.succeed(7))
            assert.strictEqual(value, 7)
            const captured = yield* lines
            assert.deepStrictEqual(captured, ["::group::install", "::endgroup::"])
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "closes the group even when the effect fails",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* Effect.flip(logger.group("install", Effect.fail("boom")))
            const captured = yield* lines
            assertSome(A.last(captured), "::endgroup::")
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "escapes a group name that would otherwise inject a command",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* logger.group("bad\n::error::smuggled", Effect.void)
            const captured = yield* lines
            assert.strictEqual(captured[0], "::group::bad%0A::error::smuggled")
          })
        )
      }
    )
  })

  describe("annotations", () => {
    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "emits a notice with its source annotation",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            yield* (yield* ActionLogger).notice("looks odd", { file: "src/a.ts", startLine: 12 })
            const captured = yield* lines
            assert.deepStrictEqual(captured, ["::notice file=src/a.ts,line=12::looks odd"])
          })
        )
      }
    )

    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "annotated puts file and line on a log the workflow logger renders",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.annotated({ file: "src/b.ts", startLine: 3, startColumn: 5 }, Effect.logWarning("careful"))
          const captured = yield* lines
          assert.deepStrictEqual(captured, ["::warning file=src/b.ts,line=3,col=5::careful"])
        })
      )
    })
  })

  describe("the workflow-command logger", () => {
    const logged = Effect.fn("logged")(function* <A, E>(
      program: Effect.Effect<A, E>
    ): Effect.fn.Return<ReadonlyArray<string>, E> {
      yield* program
      return yield* lines
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "maps error to ::error::",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const logged7 = yield* logged(Effect.logError("it broke"))
          assert.deepStrictEqual(logged7, ["::error::it broke"])
        })
      )
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "maps warning to ::warning::",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const logged8 = yield* logged(Effect.logWarning("careful"))
          assert.deepStrictEqual(logged8, ["::warning::careful"])
        })
      )
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "maps info to plain text, with no command prefix",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const logged9 = yield* logged(Effect.logInfo("hello"))
          assert.deepStrictEqual(logged9, ["hello"])
        })
      )
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "maps debug to ::debug::",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const captured = yield* logged(
            Effect.logDebug("noisy").pipe(Effect.provideService(References.MinimumLogLevel, "All"))
          )
          assert.deepStrictEqual(captured, ["::debug::noisy"])
        })
      )
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "escapes a newline so a log line cannot become a second command",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const logged10 = yield* logged(Effect.logError("line one\n::error::smuggled"))
          assert.deepStrictEqual(logged10, ["::error::line one%0A::error::smuggled"])
        })
      )
    })

    it.layer(ActionLogger.layerLogger, { timeout: "30 seconds" })((it) => {
      it.effect(
        "joins a multi-part message",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const logged11 = yield* logged(Effect.logInfo("count", 3))
          assert.deepStrictEqual(logged11, ["count 3"])
        })
      )
    })
  })

  describe("buffering", () => {
    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "captures verbose output and flushes it when the step succeeds",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* logger.withBuffer(
              "install",
              Effect.logInfo("resolving").pipe(Effect.andThen(Effect.logInfo("done")))
            )
            const captured = yield* lines
            assert.deepStrictEqual(bufferedFor("install", captured), ["resolving", "done"])
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "flushes the transcript when the step fails",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* Effect.flip(
              logger.withBuffer("install", Effect.andThen(Effect.logInfo("resolving"), Effect.fail("boom")))
            )
            const captured = yield* lines
            assert.deepStrictEqual(bufferedFor("install", captured), ["resolving"])
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "onSuccess: 'Discard' drops the transcript when the step succeeds",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            const value = yield* logger.withBuffer(
              "install",
              Effect.logInfo("resolving").pipe(Effect.andThen(Effect.logInfo("done")), Effect.as(7)),
              { onSuccess: "Discard" }
            )
            assert.strictEqual(value, 7)
            const captured = yield* lines
            assert.deepStrictEqual(captured, [], "A green step leaves NOTHING behind — no header, no footer, no body.")
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "onSuccess: 'Discard' still flushes the transcript when the step fails",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* Effect.flip(
              logger.withBuffer("install", Effect.andThen(Effect.logInfo("resolving"), Effect.fail("boom")), {
                onSuccess: "Discard"
              })
            )
            const captured = yield* lines
            assert.deepStrictEqual(
              bufferedFor("install", captured),
              ["resolving"],
              "Discard is a statement about SUCCESS only; the failure transcript is exactly what the buffer was kept for."
            )
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "onSuccess: 'Flush' spelled explicitly matches the default",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* logger.withBuffer("install", Effect.logInfo("resolving"), { onSuccess: "Flush" })
            const captured = yield* lines
            assert.deepStrictEqual(bufferedFor("install", captured), ["resolving"])
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "onSuccess: 'Discard' does not suppress warnings, which never entered the buffer",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* logger.withBuffer(
              "install",
              Effect.andThen(Effect.logWarning("deprecated"), Effect.logInfo("done")),
              {
                onSuccess: "Discard"
              }
            )
            const captured = yield* lines
            assert.deepStrictEqual(
              captured,
              ["::warning::deprecated"],
              "The warning went out live; only the Info transcript was discarded."
            )
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "passes warnings through immediately rather than burying them in the buffer",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* logger.withBuffer("install", Effect.andThen(Effect.logWarning("deprecated"), Effect.logInfo("done")))
            const captured = yield* lines
            assert.strictEqual(
              captured[0],
              "::warning::deprecated",
              "The warning is emitted before the flush header, so it is visible while the step is still running."
            )
            assert.deepStrictEqual(bufferedFor("install", captured), ["done"])
          })
        )
      }
    )

    it.layer(
      Layer.mergeAll(
        ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({ RUNNER_DEBUG: "1" }))),
        ActionLogger.layerLogger
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "does not buffer when the runner has step debugging enabled",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.withBuffer("install", Effect.logInfo("resolving"))
          const captured = yield* lines
          assert.deepStrictEqual(captured, ["resolving"])
        })
      )
    })

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "flushes an enclosing buffer inside the group that failed",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            yield* Effect.flip(
              logger.withBuffer(
                "install",
                logger.group("resolve", Effect.andThen(Effect.logInfo("resolving"), Effect.fail("boom")))
              )
            )
            const captured = yield* lines
            const endGroup = yield* Effect.fromOption(indexOfLine(captured, "::endgroup::"))
            const flushed = yield* Effect.fromOption(indexOfLine(captured, 'Buffered output for "install"'))
            assert.isAbove(endGroup, 0, "the group must close")
            assert.isBelow(flushed, endGroup, "the transcript belongs inside the group that failed")
            assert.deepStrictEqual(bufferedFor("install", captured), ["resolving"])
          })
        )
      }
    )

    it.layer(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), { timeout: "30 seconds" })(
      (it) => {
        it.effect(
          "keeps concurrent buffers separate",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            const logger = yield* ActionLogger
            const leftInside = yield* Latch.make()
            const rightInside = yield* Latch.make()
            const leftDone = yield* Latch.make()
            yield* Effect.all(
              [
                logger.withBuffer(
                  "left",
                  Effect.gen(function* () {
                    yield* Effect.logInfo("left-first")
                    yield* leftInside.open
                    yield* rightInside.await
                    yield* Effect.logInfo("left-second")
                    yield* leftDone.open
                  })
                ),
                Effect.gen(function* () {
                  yield* leftInside.await
                  yield* logger.withBuffer(
                    "right",
                    Effect.gen(function* () {
                      yield* Effect.logInfo("right-only")
                      yield* rightInside.open
                      yield* leftDone.await
                    })
                  )
                })
              ],
              { concurrency: 2 }
            )
            const captured = yield* lines
            assert.deepStrictEqual(
              bufferedFor("left", captured),
              ["left-first", "left-second"],
              'THREE latches, and the order is the whole test. A save/restore implementation over a shared "current buffer" global is LIFO-correct whenever two buffers nest, so the obvious interleaving passes for the wrong reason. This order forces LEFT TO LOG WHILE RIGHT\'S BUFFER IS STILL APPLIED AND UNRESTORED — which only a fiber-local implementation survives.'
            )
            assert.deepStrictEqual(bufferedFor("right", captured), ["right-only"])
          })
        )
      }
    )
  })

  describe("steps", () => {
    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "trades the transcript for exactly one summary line on success",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          const value = yield* logger.withStep(
            "install",
            Effect.logInfo("resolving").pipe(Effect.andThen(Effect.logInfo("done")), Effect.as(7))
          )
          assert.strictEqual(value, 7)
          const lines12 = yield* lines
          assert.deepStrictEqual(
            lines12,
            ["✅ install"],
            'withStep renders its summary through Effect.logInfo, so the log-to-workflow-command logger has to be installed for the line to be observable — the same one Action.run installs. The whole point: two verbose lines in, one summary line out. This is the step withBuffer({ onSuccess: "Discard" }) alone cannot reach — it leaves ZERO lines.'
          )
        })
      )
    })

    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "a supplied summary replaces the default line",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.withStep("install", Effect.logInfo("resolving"), { summary: "installed 42 packages" })
          const lines13 = yield* lines
          assert.deepStrictEqual(lines13, ["installed 42 packages"])
        })
      )
    })

    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "emits the failure header BEFORE the transcript it announces",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* Effect.flip(
            logger.withStep("install", Effect.andThen(Effect.logInfo("resolving"), Effect.fail("boom")))
          )
          const captured = yield* lines
          const header = yield* Effect.fromOption(indexOfLine(captured, "❌ install"))
          const flushed = yield* Effect.fromOption(indexOfLine(captured, 'Buffered output for "install"'))
          assert.isAtLeast(header, 0, "the failure header must be emitted")
          assert.isBelow(header, flushed, "the header introduces the transcript, so it cannot follow it")
          assert.deepStrictEqual(bufferedFor("install", captured), ["resolving"])
          assert.isFalse(
            A.contains(captured, "✅ install"),
            "The success line is a statement about success; a failed step must not claim one. Mutating the Effect.tap to Effect.onExit fails here."
          )
        })
      )
    })

    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "the summary is never captured by the buffer it replaces",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.withStep("install", Effect.logInfo("resolving"))
          const captured = yield* lines
          assert.deepStrictEqual(
            captured,
            ["✅ install"],
            "Emitting the summary INSIDE the buffered region would discard it along with the transcript, leaving a green step with no line at all."
          )
        })
      )
    })

    it.layer(
      Layer.mergeAll(ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({}))), ActionLogger.layerLogger),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "warnings still go out live rather than into the discarded transcript",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.withStep("install", Effect.andThen(Effect.logWarning("deprecated"), Effect.logInfo("done")))
          const lines14 = yield* lines
          assert.deepStrictEqual(lines14, ["::warning::deprecated", "✅ install"])
        })
      )
    })

    it.layer(
      Layer.mergeAll(
        ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({ RUNNER_DEBUG: "1" }))),
        ActionLogger.layerLogger
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "keeps the summary when step debugging turns buffering off",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.withStep("install", Effect.logInfo("resolving"))
          const lines15 = yield* lines
          assert.deepStrictEqual(
            lines15,
            ["resolving", "✅ install"],
            "Verbose output goes live AND the summary still lands: someone asking for debug output has not asked to lose the line naming what passed."
          )
        })
      )
    })

    it.layer(
      Layer.mergeAll(
        ActionLogger.layer.pipe(Layer.provide(ActionEnvironment.layerTest({ RUNNER_DEBUG: "1" }))),
        ActionLogger.layerLogger
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "under step debugging a FAILING step emits the header after the live transcript",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* Effect.flip(
            logger.withStep("install", Effect.andThen(Effect.logInfo("resolving"), Effect.fail("boom")))
          )
          const captured = yield* lines
          assert.deepStrictEqual(
            captured,
            ["resolving", "❌ install"],
            "Header-before-transcript ordering applies only to buffered failures. With step debugging, output is already live when tapCause runs, so the failure header lands last; the documentation qualifies that ordering."
          )
        })
      )
    })

    it.layer(ActionLogger.layerTest(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "the test double passes the effect through without a summary",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          const withStep16 = yield* logger.withStep("step", Effect.succeed("value"))
          assert.strictEqual(withStep16, "value")
          const lines17 = yield* lines
          assert.deepStrictEqual(lines17, [])
        })
      )
    })
  })

  describe("silence", () => {
    it.layer(ActionLogger.layerSilent, { timeout: "30 seconds" })((it) => {
      it.effect(
        "layerSilent drops log output entirely",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          yield* Effect.logError("would be noisy")
          const lines18 = yield* lines
          assert.deepStrictEqual(lines18, [])
        })
      )
    })

    it.layer(ActionLogger.layerSilent, { timeout: "30 seconds" })((it) => {
      it.effect(
        "layerSilent still serves the service, passing effects through",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          const group19 = yield* logger.group("quiet", Effect.succeed(1))
          assert.strictEqual(group19, 1)
          const lines20 = yield* lines
          assert.deepStrictEqual(lines20, [])
        })
      )
    })
  })

  describe("test double", () => {
    it.layer(ActionLogger.layerTest(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "the default double is silent rather than dying",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
          const logger = yield* ActionLogger
          yield* logger.notice("nothing to see")
          const withBuffer21 = yield* logger.withBuffer("step", Effect.succeed("value"))
          assert.strictEqual(withBuffer21, "value")
          const lines22 = yield* lines
          assert.deepStrictEqual(lines22, [])
        })
      )
    })

    {
      const notices: Array<string> = []
      it.layer(
        ActionLogger.layerTest({
          notice: dual(
            (args) => P.isString(args[0]),
            (message: string, _properties?: AnnotationProperties.Encoded): Effect.Effect<void> =>
              Effect.sync(() => void notices.push(message))
          )
        }),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "an override wins over the silent default",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionLogger> {
            yield* (yield* ActionLogger).notice("recorded")
            assert.deepStrictEqual(notices, ["recorded"])
          })
        )
      })
    }
  })
})

describe("WithStepOptions codec property", () => {
  it.effect.prop(
    "WithStepOptions round-trips through its codec",
    [Arbitrary.schema(WithStepOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
      const argument = S.decodeEffect(WithStepOptions)
      const value7 = yield* S.encodeEffect(WithStepOptions)(value)
      const value23 = yield* argument(value7)
      assert.deepStrictEqual(value23, value)
    }),
    { arbitrary: fcRuns(100) }
  )
})
