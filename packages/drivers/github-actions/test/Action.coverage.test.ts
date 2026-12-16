import { assert, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { Action, ActionFailedError, ActionRuntime, describeCause } from "@beep/github-actions/Action"
import { throwInTest } from "@beep/test-throw"

class Missing extends S.Opaque<Missing, { readonly brand: unique symbol }>()(S.TaggedStruct("Missing", {})) {}

class Numeric extends S.Opaque<Numeric, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Numeric", { message: S.Number })
) {}

class Empty extends S.Opaque<Empty, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Empty", { message: S.String })
) {}

class ConsoleFailed extends S.TaggedError<ConsoleFailed, { readonly brand: unique symbol }>()("ConsoleFailed", {}) {
  override get message(): string {
    return "console failed"
  }
}

const onRealConsole = <A, E>(effect: Effect.Effect<A, E>): Effect.Effect<Exit.Exit<A, E>> =>
  effect.pipe(Effect.provideService(Console.Console, console), Effect.exit)

const exitCodeOf = (exit: Exit.Exit<unknown, unknown>): number => {
  const codes: Array<number> = []
  Runtime.defaultTeardown(exit, (code) => codes.push(code))
  return A.headNonEmpty(A.append(codes, -1))
}

it.effect("cause rendering distinguishes missing, nonstring and empty tagged messages", () =>
  Effect.sync(() => {
    assert.strictEqual(describeCause(Cause.fail(Missing.make({}))), "[Missing]")
    assert.strictEqual(describeCause(Cause.fail(Numeric.make({ message: 42 }))), "[Numeric]")
    assert.strictEqual(describeCause(Cause.fail(Empty.make({ message: "" }))), "[Empty]")
    assert.strictEqual(describeCause(Cause.fail("plain")), "[unknown]: plain")
    assert.strictEqual(describeCause(Cause.empty), "the action failed with no diagnostic information")
  })
)

it.effect(
  "a broken failure console still fails the step",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const spy = vi.spyOn(console, "log").mockImplementation(() => throwInTest(ConsoleFailed.make({})))
    yield* Effect.acquireUseRelease(
      Effect.void,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const exit = yield* onRealConsole(Action.main(Effect.fail("failed"), {}))
        assert.strictEqual(exitCodeOf(exit), 1)
        assert.deepStrictEqual(
          Exit.findErrorOption(exit),
          ActionFailedError.makeOption({ summary: "the failure could not be rendered" })
        )
        assert.isAbove(spy.mock.calls.length, 0, "it.effect installs a TestConsole; these tests spy on the real one.")
      }),
      () => Effect.sync(() => spy.mockRestore())
    )
  })
)

it.effect("runtime construction exposes the static entry points without instance state", () =>
  Effect.sync(() => {
    assert.isTrue(Reflect.construct(Action, []) instanceof Action)
    assert.isTrue(Reflect.construct(ActionRuntime, []) instanceof ActionRuntime)
  })
)

it.effect(
  "an empty failure emits an error without an empty debug line",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const lines: Array<string> = []
    const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      lines.push(String(line))
    })
    yield* Effect.acquireUseRelease(
      Effect.void,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const exit = yield* onRealConsole(Action.main(Effect.failCause(Cause.empty), {}))
        assert.strictEqual(exitCodeOf(exit), 1)
        assert.deepStrictEqual(lines, ["::error::Action failed: the action failed with no diagnostic information"])
      }),
      () => Effect.sync(() => spy.mockRestore())
    )
  })
)
