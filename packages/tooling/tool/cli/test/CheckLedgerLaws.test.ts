/**
 * The ledger laws run side by side (`bun run beep check ledger-laws`): never more at once than the width, the width the
 * runner's share or four and never more than there are laws, and each law's lines printed whole, in the laws' order,
 * whichever finishes first.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import { defaultLawWidth, lawWidth, sideBySide } from "../src/commands/Check/CheckLedgerLaws.task.ts"

/** A law the test starts and ends by hand: it says it started, prints a line, waits for its gate, prints another. */
interface FakeLaw {
  readonly name: string
  readonly started: Deferred.Deferred<void>
  readonly gate: Deferred.Deferred<void>
}

const fakeLaw = Effect.fnUntraced(function* (input: {
  readonly running: Ref.Ref<number>
  readonly most: Ref.Ref<number>
  readonly law: FakeLaw
}): Effect.fn.Return<string> {
  const now = yield* Ref.updateAndGet(input.running, Num.increment)
  yield* Ref.update(input.most, Num.max(now))
  yield* Console.log(`${input.law.name} starts`)
  yield* Deferred.succeed(input.law.started, undefined)
  yield* Deferred.await(input.law.gate)
  yield* Console.error(`${input.law.name} ends`)
  yield* Ref.update(input.running, Num.decrement)
  return input.law.name
})

const makeLaw = Effect.fnUntraced(function* (name: string): Effect.fn.Return<FakeLaw> {
  const started = yield* Deferred.make<void>()
  const gate = yield* Deferred.make<void>()
  return { name, started, gate }
})

describe("the ledger laws side by side", () => {
  it("takes the runner's share, else four, and never more than there are laws", () => {
    expect(lawWidth({ given: O.none(), laws: 25 })).toBe(defaultLawWidth)
    expect(lawWidth({ given: O.some(2), laws: 25 })).toBe(2)
    expect(lawWidth({ given: O.some(64), laws: 25 })).toBe(25)
    expect(lawWidth({ given: O.some(0), laws: 25 })).toBe(1)
  })

  it.effect(
    "runs no more at once than the width and prints each law whole, in the laws' order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const running = yield* Ref.make(0)
      const most = yield* Ref.make(0)
      const printed: Array<string> = []
      const capture: Console.Console = {
        ...console,
        log: (value: unknown) => {
          printed.push(`out ${String(value)}`)
        },
        error: (value: unknown) => {
          printed.push(`err ${String(value)}`)
        }
      }
      const a = yield* makeLaw("a")
      const b = yield* makeLaw("b")
      const c = yield* makeLaw("c")
      const d = yield* makeLaw("d")
      const e = yield* makeLaw("e")
      const laws = A.make(a, b, c, d, e)
      const lawsRun = yield* sideBySide({
        items: laws,
        width: 2,
        run: (law) => fakeLaw({ running, most, law })
      }).pipe(Effect.provideService(Console.Console, capture), Effect.forkChild)
      // They end b, c, a, e, d: out of the laws' order, two at a time.
      yield* Deferred.await(a.started)
      yield* Deferred.await(b.started)
      yield* Deferred.succeed(b.gate, undefined)
      yield* Deferred.await(c.started)
      yield* Deferred.succeed(c.gate, undefined)
      yield* Deferred.await(d.started)
      yield* Deferred.succeed(a.gate, undefined)
      yield* Deferred.await(e.started)
      yield* Deferred.succeed(e.gate, undefined)
      yield* Deferred.succeed(d.gate, undefined)
      const answers = yield* Fiber.join(lawsRun)
      expect(answers).toEqual(["a", "b", "c", "d", "e"])
      const widest = yield* Ref.get(most)
      expect(widest).toBe(2)
      expect(printed).toEqual([
        "out a starts",
        "err a ends",
        "out b starts",
        "err b ends",
        "out c starts",
        "err c ends",
        "out d starts",
        "err d ends",
        "out e starts",
        "err e ends"
      ])
    })
  )
})
