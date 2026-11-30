/**
 * The data grid's callbacks (an upload, a delete, a new row, a copy, a paste) start inside the event that asked for
 * them. The rule that would hurt if wrong: a clipboard call made a turn later is outside the person's gesture, and a
 * browser that asks for one refuses the copy. `settle` only turns how the callback ends into a `Result`.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import { expect, vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { settle } from "@inventory/ui/components/data-grid/data-grid-utils"

const why = (error: unknown) => (P.isError(error) ? error.message : "refused")

it.effect(
  "calls the callback at once, before the code after it runs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const callback = vi.fn<Parameters<typeof settle<number, string>>[0]>().mockResolvedValue(1)
    const settled = yield* Effect.forkChild(
      Effect.promise(() => settle(callback, why)),
      { startImmediately: true }
    )
    expect(callback).toHaveBeenCalledTimes(1)
    const outcome = yield* Fiber.join(settled)
    expect(outcome).toEqual(Result.succeed(1))
  })
)

it.effect("fails the same way for a callback that throws at once and one whose promise is rejected", () =>
  Effect.map(
    Effect.all(
      [
        Effect.promise(() => settle((): number => throwInTest(new TypeError("no clipboard")), why)),
        Effect.promise(() =>
          settle(
            vi.fn<Parameters<typeof settle<number, string>>[0]>().mockRejectedValue(new TypeError("no clipboard")),
            why
          )
        )
      ],
      { concurrency: "unbounded" }
    ),
    (outcomes) => expect(outcomes).toEqual([Result.fail("no clipboard"), Result.fail("no clipboard")])
  )
)
