/**
 * A follow-up waits for its work to end, never runs inside the call that started it, and is told how it ended
 * (`onceEnded`); a press sets its write in the same click and hands the follow-up the write's answer, even with
 * nothing mounted to hold the write (`press`). Both stand where a Promise's `.then` stood.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { throwInTest } from "@beep/test-throw"

import { onceEnded } from "@inventory/client/Api.rules"
import { press } from "@inventory/client/Api.runtime"

class Refused extends S.TaggedError<Refused, { readonly brand: unique symbol }>()("Refused", {}) {
  static readonly is = S.is(this)
}
class Thrown extends S.TaggedError<Thrown, { readonly brand: unique symbol }>()("Thrown", {}) {}

/** The typed failure an exit holds, if it holds one. */
const refusedOf = <A, E>(exit: Exit.Exit<A, E>): O.Option<Refused> =>
  Exit.match(exit, {
    onFailure: (cause) => cause.pipe(Cause.findErrorOption, O.filter(Refused.is)),
    onSuccess: () => O.none()
  })

const logs: Array<{ readonly level: string; readonly message: unknown }> = []
const keeping = Logger.make(({ logLevel, message }) => {
  logs.push({ level: logLevel, message })
})

describe("onceEnded", () => {
  it.effect(
    "hands the follow-up how the work ended, only after the call that started it has returned",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // Built first, so the run below starts at once, as on the app's runtime.
      yield* pageRuntime().contextEffect
      const seen: Array<string> = []
      const told = yield* Deferred.make<void>()
      pageRuntime().runFork(
        Effect.succeed(1).pipe(
          onceEnded((exit) => {
            seen.push(Exit.match(exit, { onFailure: () => "failed", onSuccess: (value) => `ended with ${value}` }))
            Deferred.doneUnsafe(told, Exit.void)
          })
        )
      )
      seen.push("returned")
      yield* Deferred.await(told)
      expect(seen).toEqual(["returned", "ended with 1"])
    })
  )

  it.effect(
    "hands the follow-up a typed failure as the exit's own, and never fails itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const told = yield* Deferred.make<O.Option<Refused>>()
      const ended = yield* Effect.exit(
        Refused.make({}).pipe(
          Effect.fail,
          onceEnded((exit) => Deferred.doneUnsafe(told, exit.pipe(refusedOf, Exit.succeed)))
        )
      )
      const refused = yield* Deferred.await(told)
      expect([Exit.isSuccess(ended), O.isSome(refused)]).toEqual([true, true])
    })
  )
})

layer(Logger.layer([keeping]))("a follow-up that throws", (it) => {
  it.effect(
    "is logged at Error, and the work still ends quietly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      logs.length = 0
      const ended = yield* Effect.exit(Effect.succeed(1).pipe(onceEnded(() => throwInTest(Thrown.make({})))))
      assertTrue(Exit.isSuccess(ended))
      expect(A.map(logs, (log) => log.level)).toEqual(["Error"])
      expect(logs[0]?.message).toEqual(["A follow-up failed after its work ended"])
    })
  )
})

describe("press", () => {
  it.effect(
    "sets the write in the same click, and hands the follow-up its answer with nothing mounted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* pageRuntime().contextEffect
      const gate = yield* Deferred.make<number>()
      const write = Atom.fn((n: number) =>
        gate.pipe(
          Deferred.await,
          Effect.map((answer) => answer + n)
        )
      )
      const registry = AtomRegistry.make()
      const told = yield* Deferred.make<Exit.Exit<number>>()
      press({ registry, write, value: 1, ended: (exit) => Deferred.doneUnsafe(told, Exit.succeed(exit)) })
      // Waiting at once: a second press in the same click would see the write under way.
      expect(AsyncResult.isWaiting(registry.get(write))).toBe(true)
      yield* Deferred.succeed(gate, 41)
      const exit = yield* Deferred.await(told)
      expect(exit).toEqual(Exit.succeed(42))
    })
  )

  it.effect(
    "a second press of a write that already holds an answer hands the follow-up the new answer, once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* pageRuntime().contextEffect
      const gate = yield* Deferred.make<number>()
      const write = Atom.fn((n: number) => (n === 1 ? Effect.succeed(1) : Deferred.await(gate)))
      const registry = AtomRegistry.make()
      // Mounted, as a screen holds it, so the first answer is still there when the second press comes.
      const unmount = registry.mount(write)
      const first = yield* Deferred.make<Exit.Exit<number>>()
      press({ registry, write, value: 1, ended: (exit) => Deferred.doneUnsafe(first, Exit.succeed(exit)) })
      const firstExit = yield* Deferred.await(first)
      expect(firstExit).toEqual(Exit.succeed(1))
      registry.get(write).pipe(AsyncResult.isSuccess, assertTrue)
      const seen: Array<Exit.Exit<number>> = []
      const second = yield* Deferred.make<void>()
      press({
        registry,
        write,
        value: 2,
        ended: (exit) => {
          seen.push(exit)
          Deferred.doneUnsafe(second, Exit.void)
        }
      })
      // The first answer is not taken for the second: nothing is handed over until the second write answers.
      yield* Effect.yieldNow
      expect(seen).toEqual([])
      yield* Deferred.succeed(gate, 42)
      yield* Deferred.await(second)
      yield* Effect.yieldNow
      expect(seen).toEqual([Exit.succeed(42)])
      unmount()
    })
  )

  it.effect(
    "hands the follow-up the write's typed failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const write = Atom.fn((_: void) => Effect.fail(Refused.make({})))
      const registry = AtomRegistry.make()
      const told = yield* Deferred.make<O.Option<Refused>>()
      press({
        registry,
        write,
        value: undefined,
        ended: (exit) => Deferred.doneUnsafe(told, exit.pipe(refusedOf, Exit.succeed))
      })
      const refused = yield* Deferred.await(told)
      assertTrue(O.isSome(refused))
    })
  )
})
